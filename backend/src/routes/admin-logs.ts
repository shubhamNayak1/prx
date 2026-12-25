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

/** All three routes are tenant-scoped: an Admin can only see their own
 *  company's rows. Rows with companyId = null (unauthenticated requests —
 *  login, signup, /healthz) are never exposed to any tenant admin. */
router.get('/errors', async (req, res) => {
  const q = parseQuery(req.query, listQuery, res);
  if (!q) return;
  const where = { companyId: req.auth!.companyId };
  const errors = await prisma.errorLog.findMany({
    where,
    orderBy: { at: 'desc' },
    take: q.limit ?? 100,
  });
  const total = await prisma.errorLog.count({ where });
  res.json({ errors, total });
});

router.get('/slow', async (req, res) => {
  const q = parseQuery(req.query, listQuery, res);
  if (!q) return;
  const where = {
    companyId: req.auth!.companyId,
    ...(q.minDurationMs != null ? { durationMs: { gte: q.minDurationMs } } : {}),
  };
  const slow = await prisma.slowQueryLog.findMany({
    where,
    orderBy: { at: 'desc' },
    take: q.limit ?? 100,
  });
  const total = await prisma.slowQueryLog.count({ where });
  res.json({ slow, total });
});

/** Quick summary tile for the admin dashboard. */
router.get('/summary', async (req, res) => {
  const since = new Date(Date.now() - 24 * 3600_000);
  const tenant = { companyId: req.auth!.companyId };
  const [errorsLast24, slowLast24, latestError, slowMedian] = await Promise.all([
    prisma.errorLog.count({ where: { ...tenant, at: { gte: since } } }),
    prisma.slowQueryLog.count({ where: { ...tenant, at: { gte: since } } }),
    prisma.errorLog.findFirst({ where: tenant, orderBy: { at: 'desc' } }),
    prisma.slowQueryLog.aggregate({
      where: { ...tenant, at: { gte: since } },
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
