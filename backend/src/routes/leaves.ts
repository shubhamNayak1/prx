import { Router } from 'express';
import { z } from 'zod';
import { LeaveType, LeaveStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { isApprover, isManager } from '../lib/roles';
import { audit } from '../lib/audit';

const router = Router();
router.use(requireAuth);

/* ─────────────── Utilities ─────────────── */

// Returns the inclusive day count between two local-midnight-UTC dates.
// e.g. 2027-01-05 → 2027-01-07 = 3 days.
function dayCount(startIso: string, endIso: string): number {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const ms = end.getTime() - start.getTime();
  return Math.round(ms / (24 * 60 * 60 * 1000)) + 1;
}

function parseDateOnly(s: string): Date {
  // s is YYYY-MM-DD. Store as UTC midnight so day boundaries don't shift by zone.
  const [y, m, d] = s.split('-').map((n) => parseInt(n, 10));
  return new Date(Date.UTC(y, m - 1, d));
}

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

/* ─────────────── Create leave request ─────────────── */

const createSchema = z.object({
  type: z.nativeEnum(LeaveType),
  startDate: dateStr,
  endDate: dateStr,
  halfDay: z.boolean().optional(),
  reason: z.string().max(500).optional(),
});

router.post('/', async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  }
  const { type, startDate, endDate, halfDay, reason } = parsed.data;
  if (endDate < startDate) {
    return res.status(400).json({ error: 'endDate must be on or after startDate' });
  }
  if (halfDay && startDate !== endDate) {
    return res.status(400).json({ error: 'Half-day leave must be a single day' });
  }

  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  const days = halfDay ? 0.5 : dayCount(startDate, endDate);

  const leave = await prisma.leaveRequest.create({
    data: {
      companyId: req.auth!.companyId,
      userId: req.auth!.userId,
      type,
      startDate: start,
      endDate: end,
      halfDay: !!halfDay,
      totalDays: days,
      reason,
    },
  });
  res.status(201).json({ leave });
});

/* ─────────────── My leaves (any role, own records) ─────────────── */

router.get('/mine', async (req, res) => {
  const leaves = await prisma.leaveRequest.findMany({
    where: { userId: req.auth!.userId },
    orderBy: { startDate: 'desc' },
    take: 60,
  });
  res.json({ leaves });
});

/* ─────────────── Pending leaves to approve ─────────────── */

router.get('/pending', async (req, res) => {
  const me = req.auth!;
  if (!isApprover(me.role)) {
    return res.status(403).json({ error: 'Only approvers can view pending leaves' });
  }

  // Find the ids of users downstream from me in the hierarchy. Admins see all.
  let userIds: string[] | null = null;
  if (isManager(me.role)) {
    const descendants = await subtree(me.userId, me.companyId);
    userIds = descendants;
  }

  const leaves = await prisma.leaveRequest.findMany({
    where: {
      companyId: me.companyId,
      status: LeaveStatus.PENDING,
      ...(userIds ? { userId: { in: userIds } } : {}),
    },
    orderBy: { startDate: 'asc' },
    include: {
      user: { select: { id: true, name: true, role: true } },
    },
    take: 200,
  });
  res.json({ leaves });
});

async function subtree(rootUserId: string, companyId: string): Promise<string[]> {
  const everyone = await prisma.user.findMany({
    where: { companyId },
    select: { id: true, managerId: true },
  });
  const children = new Map<string, string[]>();
  for (const u of everyone) {
    if (!u.managerId) continue;
    if (!children.has(u.managerId)) children.set(u.managerId, []);
    children.get(u.managerId)!.push(u.id);
  }
  const out: string[] = [];
  const stack = [rootUserId];
  while (stack.length) {
    const id = stack.pop()!;
    const kids = children.get(id) ?? [];
    for (const k of kids) { out.push(k); stack.push(k); }
  }
  return out;
}

/* ─────────────── Approve / reject ─────────────── */

const decideSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
  note: z.string().max(500).optional(),
});

router.post('/:id/decide', async (req, res) => {
  const me = req.auth!;
  if (!isApprover(me.role)) {
    return res.status(403).json({ error: 'Only approvers can decide leaves' });
  }
  const parsed = decideSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  }

  const leave = await prisma.leaveRequest.findFirst({
    where: { id: req.params.id, companyId: me.companyId },
  });
  if (!leave) return res.status(404).json({ error: 'Leave not found' });
  if (leave.status !== LeaveStatus.PENDING) {
    return res.status(409).json({ error: `Already ${leave.status.toLowerCase()}` });
  }

  // Managers can only decide leaves for their subtree. Admins can decide any.
  if (me.role !== Role.ADMIN) {
    const below = await subtree(me.userId, me.companyId);
    if (!below.includes(leave.userId)) {
      return res.status(403).json({ error: 'Not in your reporting chain' });
    }
  }

  const updated = await prisma.leaveRequest.update({
    where: { id: leave.id },
    data: {
      status: parsed.data.action === 'APPROVE' ? LeaveStatus.APPROVED : LeaveStatus.REJECTED,
      decidedById: me.userId,
      decidedAt: new Date(),
      decisionNote: parsed.data.note,
    },
    include: { user: { select: { name: true } } },
  });
  audit({
    companyId: me.companyId,
    actorId: me.userId,
    action: parsed.data.action === 'APPROVE' ? 'APPROVE' : 'REJECT',
    entity: 'LeaveRequest',
    entityId: updated.id,
    entityLabel: updated.user.name,
    meta: {
      type: updated.type,
      days: updated.totalDays,
      note: parsed.data.note,
    },
  });
  res.json({ leave: updated });
});

/* ─────────────── Cancel own pending leave ─────────────── */

router.post('/:id/cancel', async (req, res) => {
  const leave = await prisma.leaveRequest.findFirst({
    where: { id: req.params.id, userId: req.auth!.userId },
  });
  if (!leave) return res.status(404).json({ error: 'Leave not found' });
  if (leave.status !== LeaveStatus.PENDING) {
    return res.status(409).json({ error: 'Only pending leaves can be cancelled' });
  }
  const updated = await prisma.leaveRequest.update({
    where: { id: leave.id },
    data: { status: LeaveStatus.CANCELLED },
  });
  res.json({ leave: updated });
});

/* ─────────────── Balances ─────────────── */

// GET /api/leaves/balance?year=2027&userId=<optional>
// Returns running balance per leave type for the given user in that year.
router.get('/balance', async (req, res) => {
  const year = parseInt(String(req.query.year ?? new Date().getFullYear()), 10);
  const userId = (req.query.userId as string | undefined) ?? req.auth!.userId;

  // A user viewing someone else's balance must be their approver or an admin.
  if (userId !== req.auth!.userId) {
    if (req.auth!.role !== Role.ADMIN) {
      const below = await subtree(req.auth!.userId, req.auth!.companyId);
      if (!below.includes(userId)) {
        return res.status(403).json({ error: 'Not in your reporting chain' });
      }
    }
  }

  const quotas = await prisma.leaveQuota.findMany({
    where: { companyId: req.auth!.companyId, year },
  });
  const quotaByType = new Map(quotas.map((q) => [q.type, q.days]));

  // Approved + pending leaves whose startDate lies in this year.
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const yearEnd = new Date(Date.UTC(year + 1, 0, 1));
  const leaves = await prisma.leaveRequest.findMany({
    where: {
      userId,
      startDate: { gte: yearStart, lt: yearEnd },
      status: { in: [LeaveStatus.APPROVED, LeaveStatus.PENDING] },
    },
    select: { type: true, status: true, totalDays: true },
  });

  const used: Record<string, { approved: number; pending: number }> = {};
  for (const l of leaves) {
    const key = l.type as string;
    if (!used[key]) used[key] = { approved: 0, pending: 0 };
    if (l.status === LeaveStatus.APPROVED) used[key].approved += l.totalDays;
    else if (l.status === LeaveStatus.PENDING) used[key].pending += l.totalDays;
  }

  const rows = (['CASUAL', 'SICK', 'EARNED', 'COMP_OFF', 'LOP'] as LeaveType[]).map((t) => {
    const quota = quotaByType.get(t) ?? 0;
    const u = used[t] ?? { approved: 0, pending: 0 };
    return {
      type: t,
      quota,
      approved: u.approved,
      pending: u.pending,
      remaining: Math.max(0, quota - u.approved - u.pending),
    };
  });

  res.json({ year, userId, balances: rows });
});

export default router;
