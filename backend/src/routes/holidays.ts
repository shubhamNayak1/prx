import { Router } from 'express';
import { z } from 'zod';
import { LeaveType, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

function parseDateOnly(s: string): Date {
  const [y, m, d] = s.split('-').map((n) => parseInt(n, 10));
  return new Date(Date.UTC(y, m - 1, d));
}

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

/* ─────────────── Holidays ─────────────── */

router.get('/', async (req, res) => {
  const year = parseInt(String(req.query.year ?? new Date().getFullYear()), 10);
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year + 1, 0, 1));
  const holidays = await prisma.holiday.findMany({
    where: { companyId: req.auth!.companyId, date: { gte: start, lt: end } },
    orderBy: { date: 'asc' },
  });
  res.json({ holidays });
});

const createHoliday = z.object({
  date: dateStr,
  name: z.string().min(1).max(80),
  isOptional: z.boolean().optional(),
});

router.post('/', requireRole(Role.ADMIN), async (req, res) => {
  const parsed = createHoliday.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  }
  const date = parseDateOnly(parsed.data.date);
  try {
    const holiday = await prisma.holiday.create({
      data: {
        companyId: req.auth!.companyId,
        date,
        name: parsed.data.name,
        isOptional: !!parsed.data.isOptional,
      },
    });
    res.status(201).json({ holiday });
  } catch (e) {
    const err = e as { code?: string };
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'A holiday already exists on that date' });
    }
    throw e;
  }
});

router.delete('/:id', requireRole(Role.ADMIN), async (req, res) => {
  const target = await prisma.holiday.findFirst({
    where: { id: req.params.id, companyId: req.auth!.companyId },
  });
  if (!target) return res.status(404).json({ error: 'Holiday not found' });
  await prisma.holiday.delete({ where: { id: target.id } });
  res.status(204).end();
});

/* ─────────────── Quotas ─────────────── */

const quotaRouter = Router();
quotaRouter.use(requireAuth);

quotaRouter.get('/', async (req, res) => {
  const year = parseInt(String(req.query.year ?? new Date().getFullYear()), 10);
  const quotas = await prisma.leaveQuota.findMany({
    where: { companyId: req.auth!.companyId, year },
  });
  // Always return all 5 types, with 0 for any missing.
  const byType = new Map(quotas.map((q) => [q.type, q]));
  const all = (['CASUAL', 'SICK', 'EARNED', 'COMP_OFF', 'LOP'] as LeaveType[]).map((t) => ({
    type: t,
    days: byType.get(t)?.days ?? 0,
  }));
  res.json({ year, quotas: all });
});

const upsertQuota = z.object({
  year: z.number().int().min(2020).max(2100),
  type: z.nativeEnum(LeaveType),
  days: z.number().min(0).max(366),
});

quotaRouter.put('/', requireRole(Role.ADMIN), async (req, res) => {
  const parsed = upsertQuota.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  }
  const quota = await prisma.leaveQuota.upsert({
    where: {
      companyId_year_type: {
        companyId: req.auth!.companyId,
        year: parsed.data.year,
        type: parsed.data.type,
      },
    },
    update: { days: parsed.data.days },
    create: {
      companyId: req.auth!.companyId,
      year: parsed.data.year,
      type: parsed.data.type,
      days: parsed.data.days,
    },
  });
  res.json({ quota });
});

export { router as holidaysRouter, quotaRouter };
