import { AuditAction } from '@prisma/client';
import { prisma } from './prisma';

type AuditParams = {
  companyId: string;
  actorId?: string | null;
  actorName?: string | null;
  action: AuditAction;
  entity: string;
  entityId?: string | null;
  entityLabel?: string | null;
  meta?: unknown;
};

/**
 * Fire-and-forget audit emit. Never throws — we don't want the audit
 * logger to break a legitimate request. Call sites are at the end of
 * the work they describe (after the DB commit), so a thrown write
 * here cannot roll back the real operation.
 */
export function audit(p: AuditParams): void {
  void prisma.auditLog
    .create({
      data: {
        companyId: p.companyId,
        actorId: p.actorId ?? null,
        actorName: p.actorName ?? null,
        action: p.action,
        entity: p.entity,
        entityId: p.entityId ?? null,
        entityLabel: p.entityLabel ?? null,
        meta: (p.meta ?? undefined) as never,
      },
    })
    .catch(() => { /* Best effort — swallow. */ });
}
