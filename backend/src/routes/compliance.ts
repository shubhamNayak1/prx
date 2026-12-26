import { Router } from 'express';
import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

const DEFAULT_RADIUS_KM = 25;

/**
 * Haversine distance in kilometres between two points. Standard formula;
 * accurate enough for the "is this punch outside the rep's territory"
 * check, where we care about tens of km, not metres.
 */
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/* ─────────── UCPMP sample-distribution compliance ───────────
   Returns distributions in the window with each row marked as
   compliant (has signed slip photo) or not. Admins see all,
   managers see their subtree only.
*/
router.get(
  '/samples',
  requireRole(Role.ADMIN, Role.SENIOR_MANAGER, Role.REGIONAL_MANAGER),
  async (req, res) => {
    const monthStr = (req.query.month as string) || new Date().toISOString().slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(monthStr)) {
      return res.status(400).json({ error: 'Expected month=YYYY-MM' });
    }
    const [y, m] = monthStr.split('-').map((n) => parseInt(n, 10));
    const from = new Date(Date.UTC(y, m - 1, 1));
    const to = new Date(Date.UTC(y, m, 1));

    let userIds: string[] | null = null;
    if (req.auth!.role !== Role.ADMIN) {
      const all = await prisma.user.findMany({
        where: { companyId: req.auth!.companyId },
        select: { id: true, managerId: true },
      });
      const ids = new Set<string>();
      const walk = (parent: string) => {
        for (const u of all) if (u.managerId === parent) { ids.add(u.id); walk(u.id); }
      };
      walk(req.auth!.userId);
      userIds = Array.from(ids);
    }

    const distributions = await prisma.sampleDistribution.findMany({
      where: {
        distributedAt: { gte: from, lt: to },
        ...(userIds
          ? { userId: { in: userIds } }
          : { user: { companyId: req.auth!.companyId } }),
      },
      orderBy: { distributedAt: 'desc' },
      include: {
        user: { select: { id: true, name: true } },
        sampleIssue: {
          select: { product: { select: { id: true, name: true } } },
        },
        visit: { select: { client: { select: { id: true, name: true } } } },
      },
      take: 500,
    });

    const rows = distributions.map((d) => ({
      id: d.id,
      distributedAt: d.distributedAt,
      quantity: d.quantity,
      repName: d.user.name,
      repId: d.user.id,
      productName: d.sampleIssue.product.name,
      doctorName: d.doctorName ?? d.visit?.client?.name ?? null,
      hasSlip: !!d.signedSlipPhoto,
      slipKey: d.signedSlipPhoto,
    }));
    const compliant = rows.filter((r) => r.hasSlip).length;
    res.json({
      month: monthStr,
      total: rows.length,
      compliant,
      missing: rows.length - compliant,
      compliancePct: rows.length ? Math.round((compliant / rows.length) * 100) : null,
      rows,
    });
  },
);

/* ─────────── Out-of-area punch report ───────────
   Lists attendance rows where the punch GPS is more than the rep's
   configured radius (or DEFAULT_RADIUS_KM if unset) from their hq.
   Reps with no hqLat/hqLng are skipped — they can't be measured.
*/
router.get(
  '/out-of-area',
  requireRole(Role.ADMIN, Role.SENIOR_MANAGER, Role.REGIONAL_MANAGER),
  async (req, res) => {
    const monthStr = (req.query.month as string) || new Date().toISOString().slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(monthStr)) {
      return res.status(400).json({ error: 'Expected month=YYYY-MM' });
    }
    const [y, m] = monthStr.split('-').map((n) => parseInt(n, 10));
    const from = new Date(Date.UTC(y, m - 1, 1));
    const to = new Date(Date.UTC(y, m, 1));

    let userIds: string[] | null = null;
    if (req.auth!.role !== Role.ADMIN) {
      const all = await prisma.user.findMany({
        where: { companyId: req.auth!.companyId },
        select: { id: true, managerId: true },
      });
      const ids = new Set<string>();
      const walk = (parent: string) => {
        for (const u of all) if (u.managerId === parent) { ids.add(u.id); walk(u.id); }
      };
      walk(req.auth!.userId);
      userIds = Array.from(ids);
    }

    const attendance = await prisma.attendance.findMany({
      where: {
        date: { gte: from, lt: to },
        punchInLat: { not: null },
        punchInLng: { not: null },
        ...(userIds
          ? { userId: { in: userIds } }
          : { user: { companyId: req.auth!.companyId } }),
      },
      orderBy: { punchInAt: 'desc' },
      include: {
        user: {
          select: {
            id: true, name: true, hq: true, hqLat: true, hqLng: true, hqRadiusKm: true,
          },
        },
      },
      take: 500,
    });

    const flagged = attendance
      .map((a) => {
        const u = a.user;
        if (u.hqLat == null || u.hqLng == null) return null;
        const radius = u.hqRadiusKm ?? DEFAULT_RADIUS_KM;
        const km = haversineKm(u.hqLat, u.hqLng, a.punchInLat!, a.punchInLng!);
        if (km <= radius) return null;
        return {
          id: a.id,
          repId: u.id,
          repName: u.name,
          hq: u.hq ?? 'unset',
          date: a.date,
          punchInAt: a.punchInAt,
          distanceKm: Math.round(km),
          radiusKm: radius,
          lat: a.punchInLat,
          lng: a.punchInLng,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const reps = new Set(flagged.map((r) => r.repId));
    res.json({
      month: monthStr,
      totalChecked: attendance.length,
      flagged: flagged.length,
      flaggedReps: reps.size,
      rows: flagged,
    });
  },
);

export default router;
