import { Router } from 'express';
import { z } from 'zod';
import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { idString, isoDateTime, parseQuery } from '../lib/queryValidation';
import { notify } from '../lib/notify';
import { csvIso, toCsv } from '../lib/csv';
import { signedGetUrl, belongsToCompany, s3Configured } from '../lib/s3';

const router = Router();
router.use(requireAuth);

// Single endpoint to record a visit (offline-friendly: sent in full on check-out)
const visitSchema = z.object({
  clientId: z.string(),
  checkInAt: z.string().datetime(),
  checkInLat: z.number().optional(),
  checkInLng: z.number().optional(),
  checkOutAt: z.string().datetime().optional(),
  checkOutLat: z.number().optional(),
  checkOutLng: z.number().optional(),
  isJointWork: z.boolean().optional(),
  jointWithUserId: z.string().optional(),
  productsDiscussed: z.array(z.string()).optional(),
  notes: z.string().optional(),
  pobValue: z.number().optional().nullable(),
  paymentCollected: z.number().optional().nullable(),
  expiryAmount: z.number().optional().nullable(),
  breakageAmount: z.number().optional().nullable(),
  overdueOutstanding: z.number().optional().nullable(),
  orderValue: z.number().optional().nullable(),
  photoKey: z.string().max(256).optional().nullable(),
});

router.post('/', async (req, res) => {
  const parsed = visitSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  }
  const data = parsed.data;

  const client = await prisma.client.findFirst({
    where: { id: data.clientId, companyId: req.auth!.companyId },
  });
  if (!client) return res.status(404).json({ error: 'Client not found' });

  // Guard: a photoKey from another tenant would let one company read
  // another's photos via the signed URL we return on read. Reject hard.
  if (data.photoKey && !belongsToCompany(data.photoKey, req.auth!.companyId)) {
    return res.status(400).json({ error: 'Invalid photoKey' });
  }

  const visit = await prisma.visit.create({
    data: {
      userId: req.auth!.userId,
      clientId: data.clientId,
      checkInAt: new Date(data.checkInAt),
      checkInLat: data.checkInLat,
      checkInLng: data.checkInLng,
      checkOutAt: data.checkOutAt ? new Date(data.checkOutAt) : null,
      checkOutLat: data.checkOutLat,
      checkOutLng: data.checkOutLng,
      isJointWork: data.isJointWork ?? false,
      jointWithUserId: data.jointWithUserId,
      productsDiscussed: data.productsDiscussed ?? [],
      notes: data.notes,
      pobValue: data.pobValue ?? null,
      paymentCollected: data.paymentCollected ?? null,
      expiryAmount: data.expiryAmount ?? null,
      breakageAmount: data.breakageAmount ?? null,
      overdueOutstanding: data.overdueOutstanding ?? null,
      orderValue: data.orderValue ?? null,
      photoKey: data.photoKey ?? null,
    },
  });

  // Ping the tagged joint-work manager so they can review the visit.
  if (visit.isJointWork && visit.jointWithUserId) {
    const [me, cli] = await Promise.all([
      prisma.user.findUnique({ where: { id: req.auth!.userId }, select: { name: true } }),
      prisma.client.findUnique({ where: { id: client.id }, select: { name: true } }),
    ]);
    void notify({
      userId: visit.jointWithUserId,
      kind: 'JOINT_WORK_PENDING_REVIEW',
      title: `${me?.name ?? 'A rep'} tagged you on a joint visit`,
      body: `Visit to ${cli?.name ?? 'client'} is waiting for your review.`,
      link: '/approvals',
      entityType: 'visit',
      entityId: visit.id,
    });
  }

  res.status(201).json({ visit });
});

const visitsListQuery = z.object({
  from: isoDateTime.optional(),
  to: isoDateTime.optional(),
  userId: idString.optional(),
});

router.get('/', async (req, res) => {
  const q = parseQuery(req.query, visitsListQuery, res);
  if (!q) return;
  const { from, to, userId } = q;
  const where: any = {};
  if (from && to) where.checkInAt = { gte: new Date(from), lte: new Date(to) };

  if (req.auth!.role === Role.FIELD_PERSON) {
    where.userId = req.auth!.userId;
  } else if (userId) {
    where.userId = userId;
  } else {
    // Manager: descendants
    const all = await prisma.user.findMany({
      where: { companyId: req.auth!.companyId, isActive: true },
      select: { id: true, managerId: true },
    });
    const ids = new Set<string>();
    const collect = (m: string) => {
      for (const u of all) if (u.managerId === m) { ids.add(u.id); collect(u.id); }
    };
    collect(req.auth!.userId);
    where.userId = { in: Array.from(ids) };
  }

  const visits = await prisma.visit.findMany({
    where,
    orderBy: { checkInAt: 'desc' },
    include: {
      client: {
        select: {
          id: true, name: true, type: true,
          speciality: true, address: true, city: true, phone: true,
        },
      },
      user: { select: { id: true, name: true } },
    },
    take: 500,
  });

  // Attach a short-lived presigned GET URL for each visit's photo so
  // the client can <img src> it directly. Signing is a local crypto op
  // (no S3 round-trip), so Promise.all over the page is safe.
  const withPhoto = s3Configured()
    ? await Promise.all(visits.map(async (v) => ({
        ...v,
        photoUrl: v.photoKey ? await signedGetUrl(v.photoKey) : null,
      })))
    : visits.map((v) => ({ ...v, photoUrl: null as string | null }));

  res.json({ visits: withPhoto });
});

/**
 * CSV export of visits. Same role scoping as GET /: a field person gets
 * their own visits; admins and managers get the manager's descendant subtree
 * (or a specific `userId` within it). The window is bounded to at most
 * 90 days so the export is bounded even without `from`/`to`.
 */
const visitsCsvQuery = z.object({
  from: isoDateTime.optional(),
  to: isoDateTime.optional(),
  userId: idString.optional(),
});
router.get('/export.csv', async (req, res) => {
  const q = parseQuery(req.query, visitsCsvQuery, res);
  if (!q) return;

  const from = q.from ? new Date(q.from) : new Date(Date.now() - 90 * 24 * 3600_000);
  const to = q.to ? new Date(q.to) : new Date();
  const where: any = { checkInAt: { gte: from, lte: to } };

  if (req.auth!.role === Role.FIELD_PERSON) {
    where.userId = req.auth!.userId;
  } else if (q.userId) {
    where.userId = q.userId;
  } else {
    const all = await prisma.user.findMany({
      where: { companyId: req.auth!.companyId, isActive: true },
      select: { id: true, managerId: true },
    });
    const ids = new Set<string>();
    const collect = (m: string) => {
      for (const u of all) if (u.managerId === m) { ids.add(u.id); collect(u.id); }
    };
    collect(req.auth!.userId);
    where.userId = { in: Array.from(ids) };
  }

  const [visits, managerIdx] = await Promise.all([
    prisma.visit.findMany({
      where,
      orderBy: { checkInAt: 'asc' },
      include: {
        client: { select: { name: true, type: true, city: true } },
        user: { select: { name: true, employeeCode: true } },
      },
      take: 10_000,
    }),
    prisma.user.findMany({
      where: { companyId: req.auth!.companyId },
      select: { id: true, name: true },
    }),
  ]);
  const nameById = new Map(managerIdx.map((u) => [u.id, u.name]));

  const header = [
    'Check-in at', 'Employee code', 'Rep',
    'Client', 'Client type', 'City',
    'Check-in lat', 'Check-in lng',
    'Check-out at', 'Check-out lat', 'Check-out lng',
    'Duration (min)',
    'Products discussed', 'Notes',
    'POB', 'Order value',
    'Payment collected', 'Expiry', 'Breakage', 'Overdue',
    'Joint work', 'Joint with', 'Joint status',
  ];
  const rows = visits.map((v) => {
    const durationMin =
      v.checkOutAt
        ? Math.round((new Date(v.checkOutAt).getTime() - new Date(v.checkInAt).getTime()) / 60000)
        : '';
    const jointStatus = !v.isJointWork
      ? ''
      : v.jointWorkApproved === null
        ? 'pending'
        : v.jointWorkApproved
          ? 'approved'
          : 'rejected';
    return [
      csvIso(v.checkInAt),
      v.user.employeeCode ?? '',
      v.user.name,
      v.client.name,
      v.client.type,
      v.client.city ?? '',
      v.checkInLat ?? '', v.checkInLng ?? '',
      csvIso(v.checkOutAt),
      v.checkOutLat ?? '', v.checkOutLng ?? '',
      durationMin,
      (v.productsDiscussed ?? []).join('; '),
      v.notes ?? '',
      v.pobValue ?? '', v.orderValue ?? '',
      v.paymentCollected ?? '', v.expiryAmount ?? '',
      v.breakageAmount ?? '', v.overdueOutstanding ?? '',
      v.isJointWork ? 'yes' : 'no',
      v.jointWithUserId ? (nameById.get(v.jointWithUserId) ?? '') : '',
      jointStatus,
    ];
  });

  const csv = toCsv(header, rows);
  const fromLabel = from.toISOString().slice(0, 10);
  const toLabel = to.toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="visits-${fromLabel}_${toLabel}.csv"`,
  );
  res.send(csv);
});

/**
 * Joint-work review. Only the manager that the Field Person tagged can
 * approve/reject, and only while the visit is still pending (jointWorkApproved
 * is null). Returns 403 otherwise.
 */
const jointReviewSchema = z.object({ approved: z.boolean() });
router.patch('/:id/joint-review', async (req, res) => {
  const parsed = jointReviewSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

  const visit = await prisma.visit.findFirst({
    where: {
      id: req.params.id,
      user: { companyId: req.auth!.companyId },
    },
  });
  if (!visit) return res.status(404).json({ error: 'Visit not found' });
  if (!visit.isJointWork || !visit.jointWithUserId) {
    return res.status(400).json({ error: 'NOT_A_JOINT_WORK_VISIT' });
  }
  if (visit.jointWithUserId !== req.auth!.userId) {
    return res.status(403).json({ error: 'NOT_THE_TAGGED_MANAGER' });
  }
  if (visit.jointWorkApproved !== null) {
    return res.status(400).json({ error: 'ALREADY_REVIEWED' });
  }

  const updated = await prisma.visit.update({
    where: { id: visit.id },
    data: { jointWorkApproved: parsed.data.approved },
  });

  // Tell the field rep how their joint-work entry landed.
  const [mgr, cli] = await Promise.all([
    prisma.user.findUnique({ where: { id: req.auth!.userId }, select: { name: true } }),
    prisma.client.findUnique({ where: { id: visit.clientId }, select: { name: true } }),
  ]);
  void notify({
    userId: visit.userId,
    kind: parsed.data.approved ? 'JOINT_WORK_APPROVED' : 'JOINT_WORK_REJECTED',
    title: parsed.data.approved ? 'Joint-work confirmed' : 'Joint-work rejected',
    body: `${mgr?.name ?? 'Your manager'} reviewed your visit to ${cli?.name ?? 'client'}.`,
    link: '/joint-work',
    entityType: 'visit',
    entityId: visit.id,
  });

  res.json({ visit: updated });
});

/**
 * Pending joint-work claims for the signed-in manager — field reps tagged
 * them as the accompanying manager and the visit is awaiting their review.
 */
router.get('/joint-pending', async (req, res) => {
  if (req.auth!.role === Role.FIELD_PERSON) {
    return res.status(403).json({ error: 'MANAGER_ONLY' });
  }
  const visits = await prisma.visit.findMany({
    where: {
      user: { companyId: req.auth!.companyId },
      isJointWork: true,
      jointWithUserId: req.auth!.userId,
      jointWorkApproved: null,
    },
    orderBy: { checkInAt: 'desc' },
    include: {
      client: { select: { id: true, name: true, type: true } },
      user: { select: { id: true, name: true, employeeCode: true } },
    },
    take: 200,
  });
  res.json({ visits });
});

export default router;
