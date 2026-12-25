import { Router } from 'express';
import { z } from 'zod';
import { Attendance } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { belongsToCompany, s3Configured, signedGetUrl } from '../lib/s3';

const router = Router();
router.use(requireAuth);

const punchSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), // YYYY-MM-DD
  at: z.string().datetime(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  // S3 key under <companyId>/… — validated against the caller's companyId
  // below so one tenant can't attach another's photo.
  photoKey: z.string().max(256).optional().nullable(),
});

/** Create a new punch-in session. Refuses if there's an open session for
 *  the user+date (prevents double-tap duplicates). */
router.post('/punch-in', async (req, res) => {
  const parsed = punchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });
  const { date, at, lat, lng, photoKey } = parsed.data;
  if (photoKey && !belongsToCompany(photoKey, req.auth!.companyId)) {
    return res.status(400).json({ error: 'Invalid photoKey' });
  }
  const dateObj = new Date(date);

  const open = await prisma.attendance.findFirst({
    where: { userId: req.auth!.userId, date: dateObj, punchOutAt: null },
    orderBy: { punchInAt: 'desc' },
  });
  if (open) {
    return res.json({ attendance: await withPhotoUrls(open), alreadyPunchedIn: true });
  }

  const attendance = await prisma.attendance.create({
    data: {
      userId: req.auth!.userId,
      date: dateObj,
      punchInAt: new Date(at),
      punchInLat: lat,
      punchInLng: lng,
      punchInPhoto: photoKey ?? undefined,
    },
  });
  res.json({ attendance: await withPhotoUrls(attendance) });
});

/** Close the latest open session for this user+date. */
router.post('/punch-out', async (req, res) => {
  const parsed = punchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });
  const { date, at, lat, lng, photoKey } = parsed.data;
  if (photoKey && !belongsToCompany(photoKey, req.auth!.companyId)) {
    return res.status(400).json({ error: 'Invalid photoKey' });
  }
  const dateObj = new Date(date);

  const open = await prisma.attendance.findFirst({
    where: { userId: req.auth!.userId, date: dateObj, punchOutAt: null },
    orderBy: { punchInAt: 'desc' },
  });
  if (!open) {
    return res.status(400).json({ error: 'NO_OPEN_SESSION' });
  }

  const attendance = await prisma.attendance.update({
    where: { id: open.id },
    data: {
      punchOutAt: new Date(at),
      punchOutLat: lat,
      punchOutLng: lng,
      punchOutPhoto: photoKey ?? undefined,
    },
  });
  res.json({ attendance: await withPhotoUrls(attendance) });
});

/** Sessions for the signed-in user on a given day, newest first. Defaults
 *  to the server's UTC today. Punch-in/out store `date` as the client's
 *  local calendar day via new Date('YYYY-MM-DD'), which lands on UTC
 *  midnight — so accept the client's own day string here to keep the two
 *  sides in sync across time zones. */
router.get('/today', async (req, res) => {
  const q = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
    ? req.query.date
    : null;

  let start: Date;
  if (q) {
    start = new Date(q);
  } else {
    const now = new Date();
    start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);

  const sessions = await prisma.attendance.findMany({
    where: { userId: req.auth!.userId, date: { gte: start, lt: end } },
    orderBy: { punchInAt: 'desc' },
  });
  res.json({ sessions: await Promise.all(sessions.map(withPhotoUrls)) });
});

/**
 * Manager / admin view — today's sessions grouped per user with cumulative
 * hours. Returns one entry per descendant user, including users who haven't
 * punched in yet.
 */
router.get('/team-today', async (req, res) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const all = await prisma.user.findMany({
    where: { companyId: req.auth!.companyId, isActive: true },
    select: { id: true, name: true, role: true, employeeCode: true, managerId: true },
  });
  const descendantIds = new Set<string>();
  const collect = (mgrId: string) => {
    for (const u of all) {
      if (u.managerId === mgrId) { descendantIds.add(u.id); collect(u.id); }
    }
  };
  collect(req.auth!.userId);

  const sessions = await prisma.attendance.findMany({
    where: { date: today, userId: { in: Array.from(descendantIds) } },
    orderBy: { punchInAt: 'asc' },
  });

  const signedSessions = await Promise.all(sessions.map(withPhotoUrls));
  const byUser = new Map<string, typeof signedSessions>();
  for (const s of signedSessions) {
    const list = byUser.get(s.userId) ?? [];
    list.push(s);
    byUser.set(s.userId, list);
  }

  const records = Array.from(descendantIds).map((uid) => {
    const u = all.find((x) => x.id === uid)!;
    const sx = byUser.get(uid) ?? [];
    let totalMs = 0;
    for (const s of sx) {
      const end = s.punchOutAt ? new Date(s.punchOutAt).getTime() : Date.now();
      totalMs += Math.max(0, end - new Date(s.punchInAt).getTime());
    }
    return {
      user: { id: u.id, name: u.name, employeeCode: u.employeeCode },
      sessions: sx,
      totalMinutes: Math.round(totalMs / 60000),
      isCurrentlyIn: sx.some((s) => s.punchOutAt == null),
    };
  });

  res.json({ records });
});

// Adds presigned GET URLs for the row's photo keys. When S3 isn't
// configured or the key already looks like a full URL (legacy data),
// returns the original string as the URL so clients can still show it.
async function withPhotoUrls(a: Attendance) {
  const resolve = async (k: string | null) => {
    if (!k) return null;
    if (k.startsWith('http://') || k.startsWith('https://')) return k;
    if (!s3Configured()) return null;
    return signedGetUrl(k);
  };
  const [punchInPhotoUrl, punchOutPhotoUrl] = await Promise.all([
    resolve(a.punchInPhoto),
    resolve(a.punchOutPhoto),
  ]);
  return { ...a, punchInPhotoUrl, punchOutPhotoUrl };
}

export default router;
