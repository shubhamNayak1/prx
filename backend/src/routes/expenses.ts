import { Router } from 'express';
import { z } from 'zod';
import { Role, ExpenseType, ExpenseStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { dateOnly, idString, parseQuery } from '../lib/queryValidation';
import { notify } from '../lib/notify';
import { csvDateOnly, toCsv } from '../lib/csv';

const router = Router();
router.use(requireAuth);

const expenseSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  type: z.nativeEnum(ExpenseType),
  category: z.string().optional(),
  amount: z.number().nonnegative(),
  fromLocation: z.string().optional(),
  toLocation: z.string().optional(),
  distanceKm: z.number().nonnegative().optional(),
  modeOfTravel: z.string().optional(),
  billPhoto: z.string().optional(),
  remarks: z.string().optional(),
  actionLat: z.number().optional(),
  actionLng: z.number().optional(),
});

router.post('/', async (req, res) => {
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  }
  const data = parsed.data;
  const expense = await prisma.expense.create({
    data: {
      userId: req.auth!.userId,
      date: new Date(data.date),
      type: data.type,
      category: data.category,
      amount: data.amount,
      fromLocation: data.fromLocation,
      toLocation: data.toLocation,
      distanceKm: data.distanceKm,
      modeOfTravel: data.modeOfTravel,
      billPhoto: data.billPhoto,
      remarks: data.remarks,
      actionLat: data.actionLat,
      actionLng: data.actionLng,
    },
  });

  // Ping the submitter's direct manager so they see it in their bell.
  const me = await prisma.user.findUnique({
    where: { id: req.auth!.userId },
    select: { name: true, managerId: true },
  });
  if (me?.managerId) {
    void notify({
      userId: me.managerId,
      kind: 'EXPENSE_PENDING_REVIEW',
      title: `New expense from ${me.name}`,
      body: `₹${data.amount.toFixed(0)} · ${data.type}${data.category ? ` · ${data.category}` : ''}`,
      link: '/approvals',
      entityType: 'expense',
      entityId: expense.id,
    });
  }

  res.status(201).json({ expense });
});

const expensesListQuery = z.object({
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  status: z.nativeEnum(ExpenseStatus).optional(),
  userId: idString.optional(),
});

router.get('/', async (req, res) => {
  const q = parseQuery(req.query, expensesListQuery, res);
  if (!q) return;
  const { from, to, status, userId } = q;

  const where: any = {};
  if (from && to) where.date = { gte: new Date(from), lte: new Date(to) };
  if (status) where.status = status;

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

  const expenses = await prisma.expense.findMany({
    where,
    orderBy: { date: 'desc' },
    include: { user: { select: { id: true, name: true, employeeCode: true } } },
    take: 500,
  });
  res.json({ expenses });
});

/**
 * CSV export of expenses. Same scoping as GET /; the window defaults to the
 * last 90 days. Columns capture every field used on /approvals and the
 * TA-specific breakdown so finance can audit distance-based claims.
 */
router.get('/export.csv', async (req, res) => {
  const q = parseQuery(req.query, expensesListQuery, res);
  if (!q) return;

  const from = q.from ? new Date(q.from) : new Date(Date.now() - 90 * 24 * 3600_000);
  const to = q.to ? new Date(q.to) : new Date();
  const where: any = { date: { gte: from, lte: to } };
  if (q.status) where.status = q.status;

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

  const expenses = await prisma.expense.findMany({
    where,
    orderBy: { date: 'asc' },
    include: {
      user: { select: { name: true, employeeCode: true } },
    },
    take: 10_000,
  });

  const header = [
    'Date', 'Employee code', 'Rep',
    'Type', 'Category', 'Amount (₹)',
    'From', 'To', 'Distance (km)', 'Mode',
    'Remarks', 'Status', 'Bill photo',
  ];
  const rows = expenses.map((e) => [
    csvDateOnly(e.date),
    e.user.employeeCode ?? '',
    e.user.name,
    e.type,
    e.category ?? '',
    Number(e.amount),
    e.fromLocation ?? '',
    e.toLocation ?? '',
    e.distanceKm ?? '',
    e.modeOfTravel ?? '',
    e.remarks ?? '',
    e.status,
    e.billPhoto ?? '',
  ]);

  const csv = toCsv(header, rows);
  const fromLabel = from.toISOString().slice(0, 10);
  const toLabel = to.toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="expenses-${fromLabel}_${toLabel}.csv"`,
  );
  res.send(csv);
});

const reviewSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  remarks: z.string().optional(),
});

router.patch('/:id/review', requireRole(Role.ADMIN, Role.SENIOR_MANAGER, Role.REGIONAL_MANAGER), async (req, res) => {
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

  const expense = await prisma.expense.findFirst({
    where: { id: req.params.id },
    include: { user: true },
  });
  if (!expense || expense.user.companyId !== req.auth!.companyId) {
    return res.status(404).json({ error: 'Not found' });
  }

  const updated = await prisma.expense.update({
    where: { id: expense.id },
    data: {
      status: parsed.data.status,
      approvedBy: req.auth!.userId,
      remarks: parsed.data.remarks ?? expense.remarks,
    },
  });

  // Tell the rep what happened to their claim.
  const approved = parsed.data.status === 'APPROVED';
  const dateLabel = new Date(expense.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  void notify({
    userId: expense.userId,
    kind: approved ? 'EXPENSE_APPROVED' : 'EXPENSE_REJECTED',
    title: approved ? 'Expense approved' : 'Expense rejected',
    body: `₹${Number(expense.amount).toFixed(0)} · ${expense.type} · ${dateLabel}${parsed.data.remarks ? ` — "${parsed.data.remarks}"` : ''}`,
    link: '/expenses',
    entityType: 'expense',
    entityId: expense.id,
  });

  res.json({ expense: updated });
});

export default router;
