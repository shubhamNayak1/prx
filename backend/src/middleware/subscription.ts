import { Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { TRIAL_USER_CAP } from '../lib/billing';

/**
 * Blocks writes when the tenant's subscription is LOCKED or CANCELLED.
 * Reads continue to work so admins can log in, review data, and pay.
 * Attach after requireAuth on write routes that need gating.
 */
export async function requireActiveSubscription(req: Request, res: Response, next: NextFunction) {
  if (!req.auth) return res.status(401).json({ error: 'Unauthenticated' });
  const sub = await prisma.subscription.findUnique({
    where: { companyId: req.auth.companyId },
    select: { status: true },
  });
  if (!sub) return res.status(402).json({ error: 'NO_SUBSCRIPTION' });
  if (sub.status === 'LOCKED' || sub.status === 'CANCELLED') {
    return res.status(402).json({ error: 'SUBSCRIPTION_LOCKED', status: sub.status });
  }
  next();
}

/**
 * While the tenant is on TRIAL, caps total user accounts (every role,
 * including admins) at TRIAL_USER_CAP. Must be mounted BEFORE the
 * user-creation handler.
 */
export async function enforceTrialUserCap(req: Request, res: Response, next: NextFunction) {
  if (!req.auth) return res.status(401).json({ error: 'Unauthenticated' });

  const sub = await prisma.subscription.findUnique({
    where: { companyId: req.auth.companyId },
    select: { status: true },
  });
  if (!sub || sub.status !== 'TRIAL') return next();

  const count = await prisma.user.count({
    where: { companyId: req.auth.companyId, isActive: true },
  });
  if (count >= TRIAL_USER_CAP) {
    return res.status(402).json({
      error: 'TRIAL_USER_CAP',
      message: `Trial is limited to ${TRIAL_USER_CAP} user accounts. Upgrade to add more.`,
      cap: TRIAL_USER_CAP,
    });
  }
  next();
}
