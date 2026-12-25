import { Router } from 'express';
import { z } from 'zod';
import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { parseQuery } from '../lib/queryValidation';

const router = Router();
router.use(requireAuth, requireRole(Role.ADMIN));

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(500).optional(),
  minDurationMs: z.coerce.number().int().min(0).optional(),
});

router.get('/errors', async (req, res) => {
  const q = parseQuery(req.query, listQuery, res);
  if (!q) return;
  const errors = await prisma.errorLog.findMany({
    orderBy: { at: 'desc' },
    take: q.limit ?? 100,
  });
  const total = await prisma.errorLog.count();
  res.json({ errors, total });
});

router.get('/slow', async (req, res) => {
  const q = parseQuery(req.query, listQuery, res);
  if (!q) return;
  const where = q.minDurationMs != null ? { durationMs: { gte: q.minDurationMs } } : {};
  const slow = await prisma.slowQueryLog.findMany({
    where,
    orderBy: { at: 'desc' },
    take: q.limit ?? 100,
  });
  const total = await prisma.slowQueryLog.count({ where });
  res.json({ slow, total });
});

/** Quick summary tile for the admin dashboard. */
router.get('/summary', async (_req, res) => {
  const since = new Date(Date.now() - 24 * 3600_000);
  const [errorsLast24, slowLast24, latestError, slowMedian] = await Promise.all([
    prisma.errorLog.count({ where: { at: { gte: since } } }),
    prisma.slowQueryLog.count({ where: { at: { gte: since } } }),
    prisma.errorLog.findFirst({ orderBy: { at: 'desc' } }),
    prisma.slowQueryLog.aggregate({
      where: { at: { gte: since } },
      _avg: { durationMs: true },
      _max: { durationMs: true },
    }),
  ]);
  res.json({
    errorsLast24,
    slowLast24,
    latestErrorAt: latestError?.at ?? null,
    slowAvgMs: slowMedian._avg.durationMs ? Math.round(slowMedian._avg.durationMs) : 0,
    slowMaxMs: slowMedian._max.durationMs ?? 0,
  });
});

export default router;
