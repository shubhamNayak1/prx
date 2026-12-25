import { NotificationKind } from '@prisma/client';
import { prisma } from './prisma';

/**
 * Fire-and-forget notification emitter. Called from write routes after the
 * primary state change has already committed, so a bug here never fails
 * the user's actual action. If the DB write fails we log and move on —
 * the user will still see the underlying entity in its new state.
 */
export async function notify(input: {
  userId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  link?: string;
  entityType?: string;
  entityId?: string;
}): Promise<void> {
  try {
    await prisma.notification.create({ data: input });
  } catch (e) {
    console.error('[notify] failed', input.kind, input.userId, e);
  }
}

/** Broadcast the same notification to a list of users (dedupe handled by caller). */
export async function notifyMany(
  userIds: string[],
  base: Omit<Parameters<typeof notify>[0], 'userId'>,
): Promise<void> {
  if (userIds.length === 0) return;
  try {
    await prisma.notification.createMany({
      data: userIds.map((userId) => ({ userId, ...base })),
    });
  } catch (e) {
    console.error('[notify] bulk failed', base.kind, userIds.length, e);
  }
}
