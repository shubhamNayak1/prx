import { Router } from 'express';
import { AuditAction, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

const ACTIONS: AuditAction[] = ['CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'REJECT', 'LOGIN', 'LOGOUT'];

/* Admins see the whole company's audit trail.
   Supports simple filters so the screen can narrow down a user, an entity
   type (User, LeaveRequest, SampleIssue …) or an action. */
router.get('/', requireRole(Role.ADMIN), async (req, res) => {
  const limit = Math.min(500, Math.max(1, parseInt(String(req.query.limit ?? 100), 10)));
  const actorId = (req.query.actorId as string | undefined) || undefined;
  const entity = (req.query.entity as string | undefined) || undefined;
  const actionRaw = (req.query.action as string | undefined) || undefined;
  const action = actionRaw && ACTIONS.includes(actionRaw as AuditAction)
    ? (actionRaw as AuditAction)
    : undefined;
  const from = req.query.from ? new Date(String(req.query.from)) : undefined;
  const to = req.query.to ? new Date(String(req.query.to)) : undefined;

  const logs = await prisma.auditLog.findMany({
    where: {
      companyId: req.auth!.companyId,
      ...(actorId ? { actorId } : {}),
      ...(entity ? { entity } : {}),
      ...(action ? { action } : {}),
      ...(from || to
        ? { at: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
        : {}),
    },
    orderBy: { at: 'desc' },
    take: limit,
  });

  // Resolve actor names for rows where actorName was not captured.
  const missingNames = Array.from(new Set(
    logs
      .filter((l) => l.actorId && !l.actorName)
      .map((l) => l.actorId!)
  ));
  const namesMap = new Map<string, string>();
  if (missingNames.length > 0) {
    const users = await prisma.user.findMany({
      where: { id: { in: missingNames } },
      select: { id: true, name: true },
    });
    for (const u of users) namesMap.set(u.id, u.name);
  }

  const rows = logs.map((l) => ({
    ...l,
    actorName: l.actorName ?? (l.actorId ? namesMap.get(l.actorId) ?? null : null),
  }));

  // Lightweight facets so the UI can offer dropdowns without a second request.
  const entityCounts = await prisma.auditLog.groupBy({
    by: ['entity'],
    where: { companyId: req.auth!.companyId },
    _count: { entity: true },
    orderBy: { _count: { entity: 'desc' } },
    take: 20,
  });

  res.json({
    rows,
    entities: entityCounts.map((e) => ({ entity: e.entity, count: e._count.entity })),
    actions: ACTIONS,
  });
});

export default router;
