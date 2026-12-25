import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

/** List notifications for the signed-in user, newest first. */
router.get('/', async (req, res) => {
  const unreadOnly = String(req.query.unread ?? '') === '1';
  const where = {
    userId: req.auth!.userId,
    ...(unreadOnly ? { readAt: null } : {}),
  };
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.notification.count({
      where: { userId: req.auth!.userId, readAt: null },
    }),
  ]);
  res.json({ notifications: items, unreadCount });
});

/** Mark one notification read. */
router.patch('/:id/read', async (req, res) => {
  const r = await prisma.notification.updateMany({
    where: { id: req.params.id, userId: req.auth!.userId, readAt: null },
    data: { readAt: new Date() },
  });
  res.json({ updated: r.count });
});

/** Mark every unread notification read. */
router.patch('/read-all', async (req, res) => {
  const r = await prisma.notification.updateMany({
    where: { userId: req.auth!.userId, readAt: null },
    data: { readAt: new Date() },
  });
  res.json({ updated: r.count });
});

export default router;
