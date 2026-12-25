import { Router } from 'express';
import { z } from 'zod';
import { OrderStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

const monthRegex = /^\d{4}-\d{2}-01$/;

function toMonthDate(iso: string): Date {
  const [y, m] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, 1));
}
function monthEndExclusive(start: Date): Date {
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
}

async function subtreeIds(companyId: string, rootUserId: string, role: Role): Promise<string[]> {
  if (role === Role.FIELD_PERSON) return [rootUserId];
  const all = await prisma.user.findMany({
    where: { companyId, isActive: true },
    select: { id: true, managerId: true, role: true },
  });
  const ids = new Set<string>();
  if (role === Role.ADMIN) {
    for (const u of all) ids.add(u.id);
  } else {
    const collect = (m: string) => {
      for (const u of all) if (u.managerId === m) { ids.add(u.id); collect(u.id); }
    };
    collect(rootUserId);
  }
  return Array.from(ids);
}

// List targets for a month. Admin sees all; manager sees subtree; FP sees own.
const listQuery = z.object({
  month: z.string().regex(monthRegex),
});

router.get('/', async (req, res) => {
  const q = listQuery.safeParse(req.query);
  if (!q.success) return res.status(400).json({ error: 'month query (YYYY-MM-01) is required' });
  const month = toMonthDate(q.data.month);

  const ids = await subtreeIds(req.auth!.companyId, req.auth!.userId, req.auth!.role);
  const targets = await prisma.monthlyTarget.findMany({
    where: { companyId: req.auth!.companyId, userId: { in: ids }, month },
    include: { user: { select: { id: true, name: true, role: true, employeeCode: true } } },
  });
  res.json({ month: q.data.month, targets });
});

// Admin sets a target for one or many reps in a single call.
const upsertSchema = z.object({
  month: z.string().regex(monthRegex),
  items: z.array(z.object({
    userId: z.string(),
    visitTarget: z.number().int().min(0).max(10000),
  })).min(1).max(500),
});

router.post('/', requireRole(Role.ADMIN), async (req, res) => {
  const parsed = upsertSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });

  const { month, items } = parsed.data;
  const monthDate = toMonthDate(month);

  // Guard: every userId must belong to this tenant.
  const userIds = Array.from(new Set(items.map((i) => i.userId)));
  const users = await prisma.user.findMany({
    where: { companyId: req.auth!.companyId, id: { in: userIds } },
    select: { id: true },
  });
  if (users.length !== userIds.length) return res.status(400).json({ error: 'UNKNOWN_USER' });

  for (const i of items) {
    await prisma.monthlyTarget.upsert({
      where: {
        companyId_userId_month: {
          companyId: req.auth!.companyId,
          userId: i.userId,
          month: monthDate,
        },
      },
      update: { visitTarget: i.visitTarget, updatedBy: req.auth!.userId },
      create: {
        companyId: req.auth!.companyId,
        userId: i.userId,
        month: monthDate,
        visitTarget: i.visitTarget,
        updatedBy: req.auth!.userId,
      },
    });
  }
  res.json({ month, saved: items.length });
});

// Attainment: for each user in subtree, a month's target and the actuals.
// Visits = this user's visits in the month (what the target measures).
// Orders ₹ = approved+delivered orders this month.
// Secondary ₹ = secondary sales rows for this month, where the stockist
// has at least one visit by this user ever (the rep "owns" that stockist).
// RCPA count = audits this month.
router.get('/attainment', async (req, res) => {
  const q = listQuery.safeParse(req.query);
  if (!q.success) return res.status(400).json({ error: 'month query (YYYY-MM-01) is required' });
  const month = toMonthDate(q.data.month);
  const monthEnd = monthEndExclusive(month);

  const ids = await subtreeIds(req.auth!.companyId, req.auth!.userId, req.auth!.role);
  if (ids.length === 0) return res.json({ month: q.data.month, rows: [] });

  const [users, targets, visits, orders, rcpa, stockistLinks, secondaryRows] = await Promise.all([
    prisma.user.findMany({
      where: { companyId: req.auth!.companyId, id: { in: ids } },
      select: { id: true, name: true, role: true, employeeCode: true },
    }),
    prisma.monthlyTarget.findMany({
      where: { companyId: req.auth!.companyId, userId: { in: ids }, month },
    }),
    prisma.visit.groupBy({
      by: ['userId'],
      where: { userId: { in: ids }, checkInAt: { gte: month, lt: monthEnd } },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ['userId'],
      where: {
        userId: { in: ids },
        orderDate: { gte: month, lt: monthEnd },
        status: { in: [OrderStatus.APPROVED, OrderStatus.DELIVERED] },
      },
      _sum: { totalPaise: true },
      _count: { _all: true },
    }),
    prisma.rcpaEntry.groupBy({
      by: ['userId'],
      where: { userId: { in: ids }, date: { gte: month, lt: monthEnd } },
      _count: { _all: true },
    }),
    // Distinct (userId, stockistId) pairs for reps that have ever visited each stockist.
    prisma.visit.findMany({
      where: {
        userId: { in: ids },
        client: { type: 'STOCKIST', companyId: req.auth!.companyId },
      },
      select: { userId: true, clientId: true },
      distinct: ['userId', 'clientId'],
    }),
    prisma.secondarySale.findMany({
      where: { companyId: req.auth!.companyId, month },
      select: { stockistId: true, totalPaise: true },
    }),
  ]);

  const visitsByUser = new Map(visits.map((v) => [v.userId, v._count._all]));
  const ordersByUser = new Map(orders.map((o) => [o.userId, { sum: o._sum.totalPaise ?? 0, count: o._count._all }]));
  const rcpaByUser = new Map(rcpa.map((r) => [r.userId, r._count._all]));
  const targetByUser = new Map(targets.map((t) => [t.userId, t.visitTarget]));

  // Secondary ₹ per user: sum of this month's secondary rows whose stockist
  // belongs to that user's panel (visited by them at least once ever).
  const secondaryTotalByStockist = new Map<string, number>();
  for (const r of secondaryRows) {
    secondaryTotalByStockist.set(r.stockistId, (secondaryTotalByStockist.get(r.stockistId) ?? 0) + r.totalPaise);
  }
  const secondaryByUser = new Map<string, number>();
  for (const pair of stockistLinks) {
    const add = secondaryTotalByStockist.get(pair.clientId) ?? 0;
    secondaryByUser.set(pair.userId, (secondaryByUser.get(pair.userId) ?? 0) + add);
  }

  const rows = users.map((u) => {
    const target = targetByUser.get(u.id) ?? 0;
    const actual = visitsByUser.get(u.id) ?? 0;
    const ord = ordersByUser.get(u.id) ?? { sum: 0, count: 0 };
    return {
      userId: u.id,
      name: u.name,
      role: u.role,
      employeeCode: u.employeeCode,
      visitTarget: target,
      visitsActual: actual,
      visitAttainmentPct: target > 0 ? Math.round((actual / target) * 100) : 0,
      ordersInrPaise: ord.sum,
      ordersCount: ord.count,
      secondaryInrPaise: secondaryByUser.get(u.id) ?? 0,
      rcpaCount: rcpaByUser.get(u.id) ?? 0,
    };
  }).sort((a, b) => b.visitsActual - a.visitsActual);

  // Summary over the whole subtree.
  const totalTarget = rows.reduce((s, r) => s + r.visitTarget, 0);
  const totalActual = rows.reduce((s, r) => s + r.visitsActual, 0);
  res.json({
    month: q.data.month,
    rows,
    summary: {
      totalTarget,
      totalActual,
      attainmentPct: totalTarget > 0 ? Math.round((totalActual / totalTarget) * 100) : 0,
      totalOrdersInrPaise: rows.reduce((s, r) => s + r.ordersInrPaise, 0),
      totalSecondaryInrPaise: rows.reduce((s, r) => s + r.secondaryInrPaise, 0),
      totalRcpa: rows.reduce((s, r) => s + r.rcpaCount, 0),
    },
  });
});

export default router;
