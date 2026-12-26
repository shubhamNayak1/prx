import { Router } from 'express';
import { z } from 'zod';
import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { idString, monthString, parseQuery } from '../lib/queryValidation';
import { csvCell } from '../lib/csv';

const router = Router();
router.use(requireAuth);

// ───────── Products ─────────

router.get('/products', async (req, res) => {
  const includeRetired = req.query.includeRetired === '1';
  const products = await prisma.sampleProduct.findMany({
    where: {
      companyId: req.auth!.companyId,
      ...(includeRetired ? {} : { isActive: true }),
    },
    orderBy: { name: 'asc' },
  });
  res.json({ products });
});

const productSchema = z.object({
  name: z.string().min(1),
  unitType: z.string().default('strip'),
  isGift: z.boolean().default(false),
});

router.post('/products', requireRole(Role.ADMIN), async (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });
  const product = await prisma.sampleProduct.create({
    data: { ...parsed.data, companyId: req.auth!.companyId },
  });
  res.status(201).json({ product });
});

const productPatchSchema = z.object({
  name: z.string().min(1).optional(),
  unitType: z.string().optional(),
  isGift: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

router.patch('/products/:id', requireRole(Role.ADMIN), async (req, res) => {
  const parsed = productPatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });
  const existing = await prisma.sampleProduct.findFirst({
    where: { id: req.params.id, companyId: req.auth!.companyId },
  });
  if (!existing) return res.status(404).json({ error: 'Product not found' });
  const product = await prisma.sampleProduct.update({
    where: { id: existing.id },
    data: parsed.data,
  });
  res.json({ product });
});

router.delete('/products/:id', requireRole(Role.ADMIN), async (req, res) => {
  const existing = await prisma.sampleProduct.findFirst({
    where: { id: req.params.id, companyId: req.auth!.companyId },
    include: { _count: { select: { issues: true } } },
  });
  if (!existing) return res.status(404).json({ error: 'Product not found' });

  // Hard delete only when nothing references it; else soft-delete.
  if (existing._count.issues === 0) {
    await prisma.sampleProduct.delete({ where: { id: existing.id } });
    return res.json({ deleted: 'hard' });
  }
  await prisma.sampleProduct.update({
    where: { id: existing.id },
    data: { isActive: false },
  });
  res.json({ deleted: 'soft' });
});

// ───────── Issuance (admin issues stock to MR) ─────────

const issueSchema = z.object({
  productId: z.string(),
  userId: z.string(),
  quantity: z.number().int().positive(),
});

router.post('/issues', requireRole(Role.ADMIN, Role.SENIOR_MANAGER, Role.REGIONAL_MANAGER), async (req, res) => {
  const parsed = issueSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

  const product = await prisma.sampleProduct.findFirst({
    where: { id: parsed.data.productId, companyId: req.auth!.companyId, isActive: true },
  });
  const user = await prisma.user.findFirst({
    where: { id: parsed.data.userId, companyId: req.auth!.companyId },
  });
  if (!product || !user) return res.status(404).json({ error: 'Product or user not found' });

  const issue = await prisma.sampleIssue.create({
    data: parsed.data,
  });
  res.status(201).json({ issue });
});

const issuesListQuery = z.object({ userId: idString.optional() });

router.get('/issues', async (req, res) => {
  const q = parseQuery(req.query, issuesListQuery, res);
  if (!q) return;
  const where: any = {};
  if (req.auth!.role === Role.FIELD_PERSON) where.userId = req.auth!.userId;
  else if (q.userId) where.userId = q.userId;

  const issues = await prisma.sampleIssue.findMany({
    where,
    orderBy: { issuedAt: 'desc' },
    include: {
      product: true,
      user: { select: { id: true, name: true } },
      distributions: { select: { quantity: true } },
    },
    take: 200,
  });
  const shaped = issues.map((i) => {
    const distributed = i.distributions.reduce((s, d) => s + d.quantity, 0);
    const { distributions: _drop, ...rest } = i;
    return { ...rest, distributed, remaining: i.quantity - distributed };
  });
  res.json({ issues: shaped });
});

/**
 * Edit an outstanding issue. Admin-only. The new quantity must be at least
 * what the rep has already distributed — otherwise the rep's running balance
 * would go negative. Rejects stale edits where another concurrent distribution
 * slipped in between the client's load and the PATCH.
 */
const issuePatchSchema = z.object({
  quantity: z.number().int().positive(),
});
router.patch(
  '/issues/:id',
  requireRole(Role.ADMIN),
  async (req, res) => {
    const parsed = issuePatchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

    const issue = await prisma.sampleIssue.findFirst({
      where: {
        id: req.params.id,
        user: { companyId: req.auth!.companyId },
      },
      include: {
        distributions: { select: { quantity: true } },
      },
    });
    if (!issue) return res.status(404).json({ error: 'Issue not found' });

    const distributed = issue.distributions.reduce((s, d) => s + d.quantity, 0);
    if (parsed.data.quantity < distributed) {
      return res.status(400).json({
        error: `Quantity cannot drop below ${distributed} — that much is already distributed.`,
      });
    }

    const updated = await prisma.sampleIssue.update({
      where: { id: issue.id },
      data: { quantity: parsed.data.quantity },
    });
    res.json({
      issue: {
        ...updated,
        distributed,
        remaining: updated.quantity - distributed,
      },
    });
  },
);

/**
 * Delete an issue. Only safe when nothing has been distributed off it —
 * otherwise distribution rows would lose their anchor. Returns 409 instead
 * of silently soft-deleting because the admin needs to know they can't
 * untangle history retroactively.
 */
router.delete(
  '/issues/:id',
  requireRole(Role.ADMIN),
  async (req, res) => {
    const issue = await prisma.sampleIssue.findFirst({
      where: {
        id: req.params.id,
        user: { companyId: req.auth!.companyId },
      },
      include: { _count: { select: { distributions: true } } },
    });
    if (!issue) return res.status(404).json({ error: 'Issue not found' });

    if (issue._count.distributions > 0) {
      return res.status(409).json({
        error: `Can't delete — ${issue._count.distributions} distribution(s) already recorded against this issue. Edit the quantity instead.`,
      });
    }

    await prisma.sampleIssue.delete({ where: { id: issue.id } });
    res.json({ deleted: 'hard' });
  },
);

// ───────── Distribution (MR records giving to doctor) ─────────

const distSchema = z.object({
  sampleIssueId: z.string(),
  visitId: z.string().optional(),
  quantity: z.number().int().positive(),
  actionLat: z.number().optional(),
  actionLng: z.number().optional(),
  // UCPMP: the signed acknowledgement slip. Optional on the API so a rep
  // in a bad network spot can still log the distribution and attach the
  // photo later via PATCH. The compliance report flags any row without one.
  signedSlipPhoto: z.string().optional(),
  doctorName: z.string().optional(),
});

router.post('/distributions', async (req, res) => {
  const parsed = distSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

  const issue = await prisma.sampleIssue.findFirst({
    where: { id: parsed.data.sampleIssueId, userId: req.auth!.userId },
    include: { distributions: true },
  });
  if (!issue) return res.status(404).json({ error: 'Sample issue not found or not yours' });

  const distributed = issue.distributions.reduce((s, d) => s + d.quantity, 0);
  const remaining = issue.quantity - distributed;
  if (parsed.data.quantity > remaining) {
    return res.status(400).json({ error: `Only ${remaining} units remaining` });
  }

  const dist = await prisma.sampleDistribution.create({
    data: {
      sampleIssueId: parsed.data.sampleIssueId,
      visitId: parsed.data.visitId,
      quantity: parsed.data.quantity,
      userId: req.auth!.userId,
      actionLat: parsed.data.actionLat,
      actionLng: parsed.data.actionLng,
      signedSlipPhoto: parsed.data.signedSlipPhoto,
      doctorName: parsed.data.doctorName,
    },
  });
  res.status(201).json({ distribution: dist });
});

const distPatchSchema = z.object({
  signedSlipPhoto: z.string().optional(),
  doctorName: z.string().optional(),
});

// Attach the slip photo after the fact (e.g. for distributions logged
// offline where the photo picker couldn't reach S3 at the time).
router.patch('/distributions/:id', async (req, res) => {
  const parsed = distPatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });
  const dist = await prisma.sampleDistribution.findFirst({
    where: { id: req.params.id, userId: req.auth!.userId },
  });
  if (!dist) return res.status(404).json({ error: 'Distribution not found' });
  const updated = await prisma.sampleDistribution.update({
    where: { id: dist.id },
    data: parsed.data,
  });
  res.json({ distribution: updated });
});

// ───────── Monthly report (admin + managers) ─────────

const reportQuery = z.object({ month: monthString });

router.get(
  '/report',
  requireRole(Role.ADMIN, Role.SENIOR_MANAGER, Role.REGIONAL_MANAGER),
  async (req, res) => {
    const q = parseQuery(req.query, reportQuery, res);
    if (!q) return;
    const monthStr = q.month;
    const [y, m] = monthStr.split('-');
    const year = Number(y);
    const month = Number(m);
    const from = new Date(Date.UTC(year, month - 1, 1));
    const to = new Date(Date.UTC(year, month, 1));

    // Scope: admin → whole company; manager → own descendants.
    let userIds: string[] | null = null;
    if (req.auth!.role !== Role.ADMIN) {
      const all = await prisma.user.findMany({
        where: { companyId: req.auth!.companyId },
        select: { id: true, managerId: true },
      });
      const ids = new Set<string>();
      const collect = (m: string) => {
        for (const u of all) if (u.managerId === m) { ids.add(u.id); collect(u.id); }
      };
      collect(req.auth!.userId);
      userIds = Array.from(ids);
    }

    const where: any = {
      distributedAt: { gte: from, lt: to },
    };
    if (userIds) where.userId = { in: userIds };
    else {
      // Admin: restrict by company via the user relation
      where.user = { companyId: req.auth!.companyId };
    }

    const distributions = await prisma.sampleDistribution.findMany({
      where,
      include: {
        user: { select: { id: true, name: true } },
        sampleIssue: {
          select: {
            product: { select: { id: true, name: true, unitType: true, isGift: true } },
          },
        },
      },
    });

    type ProductCell = { productId: string; productName: string; unitType: string; isGift: boolean; quantity: number };
    type RepCell = { userId: string; userName: string; quantity: number };

    const byRepMap = new Map<string, { userId: string; userName: string; total: number; byProduct: Map<string, ProductCell> }>();
    const byProductMap = new Map<string, { productId: string; productName: string; unitType: string; isGift: boolean; total: number; byRep: Map<string, RepCell> }>();
    let grandTotal = 0;

    for (const d of distributions) {
      const uid = d.userId;
      const uname = d.user.name;
      const p = d.sampleIssue.product;

      const rep = byRepMap.get(uid) ?? { userId: uid, userName: uname, total: 0, byProduct: new Map() };
      rep.total += d.quantity;
      const repProd = rep.byProduct.get(p.id) ?? { productId: p.id, productName: p.name, unitType: p.unitType, isGift: p.isGift, quantity: 0 };
      repProd.quantity += d.quantity;
      rep.byProduct.set(p.id, repProd);
      byRepMap.set(uid, rep);

      const prod = byProductMap.get(p.id) ?? { productId: p.id, productName: p.name, unitType: p.unitType, isGift: p.isGift, total: 0, byRep: new Map() };
      prod.total += d.quantity;
      const prodRep = prod.byRep.get(uid) ?? { userId: uid, userName: uname, quantity: 0 };
      prodRep.quantity += d.quantity;
      prod.byRep.set(uid, prodRep);
      byProductMap.set(p.id, prod);

      grandTotal += d.quantity;
    }

    const byRep = Array.from(byRepMap.values())
      .map((r) => ({ userId: r.userId, userName: r.userName, total: r.total, byProduct: Array.from(r.byProduct.values()).sort((a, b) => b.quantity - a.quantity) }))
      .sort((a, b) => b.total - a.total);
    const byProduct = Array.from(byProductMap.values())
      .map((p) => ({ productId: p.productId, productName: p.productName, unitType: p.unitType, isGift: p.isGift, total: p.total, byRep: Array.from(p.byRep.values()).sort((a, b) => b.quantity - a.quantity) }))
      .sort((a, b) => b.total - a.total);

    res.json({
      month: monthStr,
      grandTotal,
      distributionCount: distributions.length,
      byRep,
      byProduct,
    });
  },
);

router.get(
  '/report.csv',
  requireRole(Role.ADMIN, Role.SENIOR_MANAGER, Role.REGIONAL_MANAGER),
  async (req, res) => {
    const q = parseQuery(req.query, reportQuery, res);
    if (!q) return;
    const monthStr = q.month;
    const [y, m] = monthStr.split('-');
    const year = Number(y);
    const month = Number(m);
    const from = new Date(Date.UTC(year, month - 1, 1));
    const to = new Date(Date.UTC(year, month, 1));

    let userIds: string[] | null = null;
    if (req.auth!.role !== Role.ADMIN) {
      const all = await prisma.user.findMany({
        where: { companyId: req.auth!.companyId },
        select: { id: true, managerId: true },
      });
      const ids = new Set<string>();
      const collect = (m: string) => {
        for (const u of all) if (u.managerId === m) { ids.add(u.id); collect(u.id); }
      };
      collect(req.auth!.userId);
      userIds = Array.from(ids);
    }

    const where: any = { distributedAt: { gte: from, lt: to } };
    if (userIds) where.userId = { in: userIds };
    else where.user = { companyId: req.auth!.companyId };

    const rows = await prisma.sampleDistribution.findMany({
      where,
      orderBy: { distributedAt: 'asc' },
      include: {
        user: { select: { name: true, employeeCode: true } },
        sampleIssue: {
          select: {
            product: { select: { name: true, unitType: true, isGift: true } },
          },
        },
        visit: {
          select: {
            checkInAt: true,
            client: { select: { name: true, type: true, city: true } },
          },
        },
      },
    });

    const header = [
      'Distributed at',
      'Employee code',
      'Rep',
      'Product',
      'Kind',
      'Unit',
      'Quantity',
      'Client',
      'Client type',
      'City',
      'Lat',
      'Lng',
    ];
    const lines = [header.map(csvCell).join(',')];
    for (const r of rows) {
      lines.push([
        r.distributedAt.toISOString(),
        r.user.employeeCode ?? '',
        r.user.name,
        r.sampleIssue.product.name,
        r.sampleIssue.product.isGift ? 'gift' : 'sample',
        r.sampleIssue.product.unitType,
        String(r.quantity),
        r.visit?.client?.name ?? '',
        r.visit?.client?.type ?? '',
        r.visit?.client?.city ?? '',
        r.actionLat != null ? String(r.actionLat) : '',
        r.actionLng != null ? String(r.actionLng) : '',
      ].map(csvCell).join(','));
    }
    const csv = lines.join('\r\n') + '\r\n';

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="samples-${monthStr}.csv"`,
    );
    res.send(csv);
  },
);

// ───────── Balance (MR's current stock) ─────────

router.get('/balance', async (req, res) => {
  const issues = await prisma.sampleIssue.findMany({
    where: { userId: req.auth!.userId },
    include: {
      product: true,
      distributions: { select: { quantity: true } },
    },
    orderBy: { issuedAt: 'desc' },
  });

  const balance = issues.map((i) => {
    const distributed = i.distributions.reduce((s, d) => s + d.quantity, 0);
    return {
      issueId: i.id,
      product: i.product,
      issued: i.quantity,
      distributed,
      remaining: i.quantity - distributed,
      issuedAt: i.issuedAt,
    };
  });

  res.json({ balance });
});

export default router;
