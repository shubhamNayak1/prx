import { Router } from 'express';
import { z } from 'zod';
import { BeatPlanStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

// First-of-month at UTC midnight. Rejects anything else so a plan is unique
// per (user, month) and target/actual math is month-aligned.
const monthStart = z.string().regex(/^\d{4}-\d{2}-01$/);
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function toMonthDate(iso: string): Date {
  const [y, m] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, 1));
}
function toDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}
function monthEndExclusive(start: Date): Date {
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
}

async function subtreeIds(companyId: string, rootUserId: string, role: Role): Promise<string[]> {
  if (role === Role.FIELD_PERSON) return [rootUserId];
  const all = await prisma.user.findMany({
    where: { companyId, isActive: true },
    select: { id: true, managerId: true },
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

async function isDescendant(companyId: string, managerId: string, targetId: string): Promise<boolean> {
  if (managerId === targetId) return true;
  const all = await prisma.user.findMany({
    where: { companyId, isActive: true },
    select: { id: true, managerId: true },
  });
  const subtree = new Set<string>();
  const walk = (m: string) => { for (const u of all) if (u.managerId === m) { subtree.add(u.id); walk(u.id); } };
  walk(managerId);
  return subtree.has(targetId);
}

// GET list — scoped: FP sees own, managers see subtree, admin sees whole tenant.
// Optional ?userId=, ?month=YYYY-MM-01. Include target/achievement roll-up.
router.get('/', async (req, res) => {
  const { userId, month } = req.query as { userId?: string; month?: string };

  let userFilter: any;
  if (req.auth!.role === Role.FIELD_PERSON) {
    userFilter = { userId: req.auth!.userId };
  } else if (userId) {
    userFilter = { userId };
  } else {
    const ids = await subtreeIds(req.auth!.companyId, req.auth!.userId, req.auth!.role);
    userFilter = { userId: { in: ids } };
  }

  const where: any = { ...userFilter };
  if (month && /^\d{4}-\d{2}-01$/.test(month)) where.monthStart = toMonthDate(month);

  const plans = await prisma.beatPlan.findMany({
    where,
    orderBy: { monthStart: 'desc' },
    include: {
      user: { select: { id: true, name: true, employeeCode: true } },
      entries: {
        include: {
          client: {
            select: { id: true, name: true, type: true, grade: true, segment: true },
          },
        },
      },
    },
    take: 100,
  });

  // For each plan, fetch this-month visit rows for that user and roll up
  // actual visits per client. "Achieved" for an entry = # of distinct dates
  // in this month where a visit to that client was logged. Target = len(plannedDates).
  const enriched = await Promise.all(plans.map(async (p) => {
    const from = p.monthStart;
    const to = monthEndExclusive(from);
    const visits = await prisma.visit.findMany({
      where: {
        userId: p.userId,
        checkInAt: { gte: from, lt: to },
        clientId: { in: p.entries.map((e) => e.clientId) },
      },
      select: { clientId: true, checkInAt: true },
    });
    const byClient = new Map<string, Set<string>>();
    for (const v of visits) {
      const key = v.checkInAt.toISOString().slice(0, 10);
      const set = byClient.get(v.clientId) ?? new Set<string>();
      set.add(key);
      byClient.set(v.clientId, set);
    }
    let totalTarget = 0, totalActual = 0;
    const entries = p.entries.map((e) => {
      const target = e.plannedDates.length;
      const actual = byClient.get(e.clientId)?.size ?? 0;
      totalTarget += target;
      totalActual += Math.min(actual, target); // achievement caps at target
      return {
        ...e,
        plannedDates: e.plannedDates.map((d) => d.toISOString().slice(0, 10)),
        target,
        actual,
      };
    });
    return {
      ...p,
      monthStart: p.monthStart.toISOString().slice(0, 10),
      entries,
      totalTarget,
      totalActual,
      attainmentPct: totalTarget > 0 ? Math.round((totalActual / totalTarget) * 100) : 0,
    };
  }));

  res.json({ plans: enriched });
});

const upsertSchema = z.object({
  userId: z.string().optional(),  // manager builds for a report; FP omits
  monthStart,
  notes: z.string().optional(),
  entries: z.array(
    z.object({
      clientId: z.string(),
      plannedDates: z.array(dateOnly).max(31),
      notes: z.string().optional(),
    }),
  ).max(500),
});

router.post('/', async (req, res) => {
  const parsed = upsertSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });

  const { userId: bodyUserId, monthStart: monthIso, notes, entries } = parsed.data;
  const targetUserId = bodyUserId ?? req.auth!.userId;
  if (targetUserId !== req.auth!.userId) {
    if (req.auth!.role === Role.FIELD_PERSON) {
      return res.status(403).json({ error: 'FIELD_PERSON_CANNOT_PLAN_FOR_OTHERS' });
    }
    const ok = await isDescendant(req.auth!.companyId, req.auth!.userId, targetUserId);
    if (!ok) return res.status(403).json({ error: 'TARGET_NOT_IN_SUBTREE' });
  }

  const month = toMonthDate(monthIso);

  // Every planned date must fall inside the plan's calendar month, and the
  // client must belong to this tenant. Reject early with a clean error.
  const nextMonth = monthEndExclusive(month);
  for (const e of entries) {
    for (const d of e.plannedDates) {
      const dd = toDate(d);
      if (dd < month || dd >= nextMonth) {
        return res.status(400).json({ error: 'DATE_OUT_OF_MONTH', details: { date: d } });
      }
    }
  }
  if (entries.length > 0) {
    const clientIds = Array.from(new Set(entries.map((e) => e.clientId)));
    const found = await prisma.client.findMany({
      where: { id: { in: clientIds }, companyId: req.auth!.companyId },
      select: { id: true },
    });
    if (found.length !== clientIds.length) {
      return res.status(400).json({ error: 'UNKNOWN_CLIENT' });
    }
  }

  // Manager building for a report → APPROVED. Self → DRAFT.
  const status = targetUserId !== req.auth!.userId
    ? BeatPlanStatus.APPROVED
    : BeatPlanStatus.DRAFT;

  const plan = await prisma.beatPlan.upsert({
    where: { userId_monthStart: { userId: targetUserId, monthStart: month } },
    update: {
      notes,
      status,
      approvedBy: targetUserId !== req.auth!.userId ? req.auth!.userId : null,
    },
    create: {
      userId: targetUserId,
      monthStart: month,
      notes,
      status,
      approvedBy: targetUserId !== req.auth!.userId ? req.auth!.userId : null,
    },
  });

  await prisma.beatPlanEntry.deleteMany({ where: { beatPlanId: plan.id } });
  if (entries.length > 0) {
    // createMany doesn't support DateTime[] portably; map to create per row.
    for (const e of entries) {
      await prisma.beatPlanEntry.create({
        data: {
          beatPlanId: plan.id,
          clientId: e.clientId,
          plannedDates: e.plannedDates.map(toDate),
          notes: e.notes,
        },
      });
    }
  }

  res.status(201).json({ plan });
});

// FP submits their DRAFT for manager review.
router.post('/:id/submit', async (req, res) => {
  const plan = await prisma.beatPlan.findFirst({
    where: { id: req.params.id },
    include: { user: true },
  });
  if (!plan || plan.user.companyId !== req.auth!.companyId) {
    return res.status(404).json({ error: 'Not found' });
  }
  if (plan.userId !== req.auth!.userId) {
    return res.status(403).json({ error: 'NOT_OWNER' });
  }
  if (plan.status !== BeatPlanStatus.DRAFT && plan.status !== BeatPlanStatus.REJECTED) {
    return res.status(409).json({ error: 'ALREADY_SUBMITTED' });
  }
  const updated = await prisma.beatPlan.update({
    where: { id: plan.id },
    data: { status: BeatPlanStatus.SUBMITTED },
  });
  res.json({ plan: updated });
});

const reviewSchema = z.object({ status: z.enum(['APPROVED', 'REJECTED']) });
router.patch(
  '/:id/review',
  requireRole(Role.ADMIN, Role.SENIOR_MANAGER, Role.REGIONAL_MANAGER),
  async (req, res) => {
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

    const plan = await prisma.beatPlan.findFirst({
      where: { id: req.params.id },
      include: { user: true },
    });
    if (!plan || plan.user.companyId !== req.auth!.companyId) {
      return res.status(404).json({ error: 'Not found' });
    }
    // Manager must own this user in their subtree.
    const ok = await isDescendant(req.auth!.companyId, req.auth!.userId, plan.userId);
    if (!ok) return res.status(403).json({ error: 'NOT_YOUR_SUBTREE' });

    const updated = await prisma.beatPlan.update({
      where: { id: plan.id },
      data: {
        status: parsed.data.status === 'APPROVED' ? BeatPlanStatus.APPROVED : BeatPlanStatus.REJECTED,
        approvedBy: req.auth!.userId,
      },
    });
    res.json({ plan: updated });
  },
);

router.delete('/:id', async (req, res) => {
  const plan = await prisma.beatPlan.findFirst({
    where: { id: req.params.id },
    include: { user: true },
  });
  if (!plan || plan.user.companyId !== req.auth!.companyId) {
    return res.status(404).json({ error: 'Not found' });
  }
  // Owner can delete a DRAFT only. Admin can delete any.
  if (req.auth!.role !== Role.ADMIN) {
    if (plan.userId !== req.auth!.userId) return res.status(403).json({ error: 'Forbidden' });
    if (plan.status !== BeatPlanStatus.DRAFT && plan.status !== BeatPlanStatus.REJECTED) {
      return res.status(409).json({ error: 'LOCKED' });
    }
  }
  await prisma.beatPlan.delete({ where: { id: plan.id } });
  res.status(204).end();
});

export default router;
