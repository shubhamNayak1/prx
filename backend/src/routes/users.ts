import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { enforceTrialUserCap } from '../middleware/subscription';
import { canReportTo } from '../lib/roles';
import { audit } from '../lib/audit';

const router = Router();

router.use(requireAuth);

// List users in current company
router.get('/', async (req, res) => {
  const users = await prisma.user.findMany({
    where: { companyId: req.auth!.companyId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      grade: true,
      employeeCode: true,
      isActive: true,
      managerId: true,
      manager: { select: { id: true, name: true } },
      createdAt: true,
    },
  });
  res.json({ users });
});

// Hierarchy view — tree of managers and their reports
router.get('/hierarchy', async (req, res) => {
  const users = await prisma.user.findMany({
    where: { companyId: req.auth!.companyId, isActive: true },
    select: {
      id: true,
      name: true,
      role: true,
      grade: true,
      managerId: true,
    },
  });
  res.json({ users });
});

const createUserSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
  phone: z.string().optional(),
  role: z.nativeEnum(Role),
  grade: z.string().optional(),
  employeeCode: z.string().optional(),
  managerId: z.string().optional().nullable(),
  hq: z.string().optional(),
  hqLat: z.number().min(-90).max(90).optional(),
  hqLng: z.number().min(-180).max(180).optional(),
  hqRadiusKm: z.number().min(0).max(1000).optional(),
});

router.post('/', requireRole(Role.ADMIN), enforceTrialUserCap, async (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  }
  const data = parsed.data;

  if (data.managerId) {
    const mgr = await prisma.user.findFirst({
      where: { id: data.managerId, companyId: req.auth!.companyId },
    });
    if (!mgr) return res.status(400).json({ error: 'Manager not found in your company' });
    if (!canReportTo(data.role, mgr.role)) {
      return res.status(400).json({
        error: 'INVALID_HIERARCHY',
        message: `A ${data.role} cannot report to a ${mgr.role}`,
      });
    }
  } else if (data.role !== Role.ADMIN) {
    // Only admins may have no manager. Everyone else needs a parent in the tree.
    return res.status(400).json({ error: 'INVALID_HIERARCHY', message: 'Non-admins must have a manager' });
  }

  const existing = await prisma.user.findUnique({ where: { email: data.email } });
  if (existing) return res.status(409).json({ error: 'Email already in use' });

  const user = await prisma.user.create({
    data: {
      companyId: req.auth!.companyId,
      name: data.name,
      email: data.email,
      phone: data.phone,
      passwordHash: bcrypt.hashSync(data.password, 10),
      role: data.role,
      grade: data.grade,
      employeeCode: data.employeeCode,
      managerId: data.managerId || null,
      // Admin vouches for the user they just added, so skip the email
      // verification gate. Self-serve signups go through /api/signup and
      // land unverified until they click the link.
      emailVerifiedAt: new Date(),
    },
    select: { id: true, name: true, email: true, role: true },
  });
  audit({
    companyId: req.auth!.companyId,
    actorId: req.auth!.userId,
    action: 'CREATE',
    entity: 'User',
    entityId: user.id,
    entityLabel: user.name,
    meta: { role: user.role, email: user.email },
  });
  res.status(201).json({ user });
});

const updateUserSchema = createUserSchema.partial().omit({ password: true }).extend({
  isActive: z.boolean().optional(),
  password: z.string().min(6).optional(),
});

router.patch('/:id', requireRole(Role.ADMIN), async (req, res) => {
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  }
  const target = await prisma.user.findFirst({
    where: { id: req.params.id, companyId: req.auth!.companyId },
  });
  if (!target) return res.status(404).json({ error: 'User not found' });

  const { password, ...rest } = parsed.data;
  const user = await prisma.user.update({
    where: { id: target.id },
    data: {
      ...rest,
      passwordHash: password ? bcrypt.hashSync(password, 10) : undefined,
    },
    select: { id: true, name: true, email: true, role: true, isActive: true, managerId: true },
  });
  // Diff only changed fields that matter — don't dump the whole patch so
  // the audit meta stays small.
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const [k, v] of Object.entries(rest)) {
    if (v !== undefined && (target as Record<string, unknown>)[k] !== v) {
      changes[k] = { from: (target as Record<string, unknown>)[k], to: v };
    }
  }
  if (password) changes.password = { from: '***', to: '***' };
  audit({
    companyId: req.auth!.companyId,
    actorId: req.auth!.userId,
    action: 'UPDATE',
    entity: 'User',
    entityId: user.id,
    entityLabel: user.name,
    meta: Object.keys(changes).length ? { changes } : undefined,
  });
  res.json({ user });
});

router.delete('/:id', requireRole(Role.ADMIN), async (req, res) => {
  const target = await prisma.user.findFirst({
    where: { id: req.params.id, companyId: req.auth!.companyId },
  });
  if (!target) return res.status(404).json({ error: 'User not found' });
  await prisma.user.update({ where: { id: target.id }, data: { isActive: false } });
  audit({
    companyId: req.auth!.companyId,
    actorId: req.auth!.userId,
    action: 'DELETE',
    entity: 'User',
    entityId: target.id,
    entityLabel: target.name,
    meta: { note: 'soft-delete (set isActive=false)' },
  });
  res.status(204).end();
});

/* ─────────────── Bulk CSV team import ───────────────
   One POST, up to 200 rows. Admin uploads { rows: [...] } already parsed
   client-side (we avoid multipart here — one less dependency). Rows are
   inserted role-first (SM → RM → FP) so managerEmail references in later
   rows can resolve to earlier ones. Errors are per-row; good rows commit,
   bad rows are reported.
*/

const BULK_LIMIT = 200;
const bulkRowSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.nativeEnum(Role),
  phone: z.string().optional(),
  employeeCode: z.string().optional(),
  grade: z.string().optional(),
  managerEmail: z.string().email().optional(),
  territory: z.string().optional(),
});

const bulkPayloadSchema = z.object({
  rows: z.array(bulkRowSchema).min(1).max(BULK_LIMIT),
});

const ROLE_ORDER_FOR_INSERT: Role[] = [
  Role.ADMIN, Role.SENIOR_MANAGER, Role.REGIONAL_MANAGER, Role.FIELD_PERSON,
];

router.post('/bulk-import', requireRole(Role.ADMIN), async (req, res) => {
  const parsed = bulkPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  }
  const rows = parsed.data.rows;
  const companyId = req.auth!.companyId;

  // Trial cap check: how many seats remain?
  const sub = await prisma.subscription.findUnique({
    where: { companyId }, select: { status: true },
  });
  if (sub && sub.status === 'TRIAL') {
    const current = await prisma.user.count({
      where: { companyId, isActive: true },
    });
    const { TRIAL_USER_CAP } = await import('../lib/billing');
    const remaining = TRIAL_USER_CAP - current;
    if (rows.length > remaining) {
      return res.status(402).json({
        error: 'TRIAL_USER_CAP',
        message: `Trial is limited to ${TRIAL_USER_CAP} users. ${remaining} seats remain; your file has ${rows.length} rows.`,
        cap: TRIAL_USER_CAP,
        remaining,
      });
    }
  }

  // Pre-check: duplicates within the file itself, and emails already in use.
  const seen = new Set<string>();
  const dupInFile: string[] = [];
  for (const r of rows) {
    const key = r.email.trim().toLowerCase();
    if (seen.has(key)) dupInFile.push(key);
    seen.add(key);
  }
  const existing = await prisma.user.findMany({
    where: { email: { in: Array.from(seen) } },
    select: { email: true },
  });
  const inUse = new Set(existing.map((u) => u.email.toLowerCase()));

  // Build a map of email → row so we can resolve managerEmail inside the batch.
  const byEmail = new Map<string, typeof rows[0]>();
  for (const r of rows) byEmail.set(r.email.trim().toLowerCase(), r);

  // Sort by role so SM/RM get created before FPs that report to them.
  const sorted = [...rows].sort(
    (a, b) => ROLE_ORDER_FOR_INSERT.indexOf(a.role) - ROLE_ORDER_FOR_INSERT.indexOf(b.role),
  );

  const errors: Array<{ email: string; error: string }> = [];
  const created: Array<{ email: string; id: string; role: Role }> = [];
  const createdByEmail = new Map<string, string>(); // email → id (for manager resolution)

  // Also pull existing company users so managerEmail can point at someone who
  // was already there before the import.
  const existingInCompany = await prisma.user.findMany({
    where: { companyId },
    select: { id: true, email: true, role: true },
  });
  const existingIdByEmail = new Map(
    existingInCompany.map((u) => [u.email.toLowerCase(), { id: u.id, role: u.role }]),
  );

  for (const r of sorted) {
    const email = r.email.trim().toLowerCase();
    if (dupInFile.includes(email)) {
      errors.push({ email, error: 'Duplicate email within the file' });
      continue;
    }
    if (inUse.has(email)) {
      errors.push({ email, error: 'A user with this email already exists' });
      continue;
    }

    let managerId: string | null = null;
    if (r.role !== Role.ADMIN) {
      if (!r.managerEmail) {
        errors.push({ email, error: 'Non-admin rows need managerEmail' });
        continue;
      }
      const mEmail = r.managerEmail.trim().toLowerCase();
      // First look at users we just created in this batch.
      const createdId = createdByEmail.get(mEmail);
      const createdRole = createdId
        ? sorted.find((x) => x.email.trim().toLowerCase() === mEmail)?.role
        : undefined;
      const existingMgr = existingIdByEmail.get(mEmail);

      if (createdId && createdRole) {
        if (!canReportTo(r.role, createdRole)) {
          errors.push({ email, error: `A ${r.role} cannot report to a ${createdRole}` });
          continue;
        }
        managerId = createdId;
      } else if (existingMgr) {
        if (!canReportTo(r.role, existingMgr.role)) {
          errors.push({ email, error: `A ${r.role} cannot report to a ${existingMgr.role}` });
          continue;
        }
        managerId = existingMgr.id;
      } else {
        errors.push({ email, error: `managerEmail ${r.managerEmail} not found` });
        continue;
      }
    }

    try {
      const user = await prisma.user.create({
        data: {
          companyId,
          name: r.name,
          email: r.email.trim().toLowerCase(),
          phone: r.phone,
          passwordHash: bcrypt.hashSync(r.password, 10),
          role: r.role,
          grade: r.grade ?? r.territory, // territory goes into grade if no grade given
          employeeCode: r.employeeCode,
          managerId,
          // Admin vouches for all users in a bulk import.
          emailVerifiedAt: new Date(),
        },
      });
      created.push({ email: user.email, id: user.id, role: user.role });
      createdByEmail.set(user.email.toLowerCase(), user.id);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Create failed';
      errors.push({ email, error: msg });
    }
  }

  res.json({
    created: created.length,
    skipped: errors.length,
    total: rows.length,
    errors,
  });
});

export default router;
