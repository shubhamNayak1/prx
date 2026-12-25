import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { z } from 'zod';
import { OAuth2Client } from 'google-auth-library';
import { prisma } from '../lib/prisma';
import { signToken } from '../lib/jwt';
import { requireAuth } from '../middleware/auth';
import { clientIp, rateLimit } from '../middleware/rateLimit';
import { sendEmail, resetEmailBody } from '../lib/email';

const router = Router();

/* ─────────────── Rate limits ─────────────── */

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 20,
  keyBy: (req) => `login:ip:${clientIp(req)}`,
  message: 'Too many login attempts from this network. Please try again in 15 minutes.',
});

/* ─────────────── Email + password login (legacy, still supported) ─────────────── */

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/login', loginLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

  const { email, password } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive) return res.status(401).json({ error: 'Invalid credentials' });

  const ok = bcrypt.compareSync(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

  // Only let verified accounts in. A self-serve signup that hasn't clicked
  // the verification link yet gets a distinct error so the UI can prompt
  // them to resend; existing accounts were backfilled to verified at
  // migration time, so no one gets locked out on upgrade.
  if (!user.emailVerifiedAt) {
    return res.status(403).json({
      error: 'VERIFY_EMAIL',
      message: 'Verify your email before signing in.',
      email: user.email,
    });
  }

  const token = signToken({ userId: user.id, companyId: user.companyId, role: user.role });
  const company = await prisma.company.findUnique({
    where: { id: user.companyId }, select: { name: true },
  });
  res.json({
    token,
    user: {
      id: user.id, email: user.email, name: user.name, role: user.role,
      companyId: user.companyId, companyName: company?.name ?? null,
    },
  });
});

/* ─────────────── Google Sign-In ───────────────
 *
 * The web client gets a Google ID token (JWT) from GIS, posts it here.
 * We verify the token's signature with Google's public keys against our
 * GOOGLE_CLIENT_ID, pull out the verified email, look up the user, and
 * issue our own JWT. The user must already exist — admins add them;
 * self-serve signup is a separate flow.
 */

const googleClientId = process.env.GOOGLE_CLIENT_ID || '';
const googleClient = new OAuth2Client(googleClientId);

const googleLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 30,
  keyBy: (req) => `google:ip:${clientIp(req)}`,
  message: 'Too many sign-in attempts. Try again in 15 minutes.',
});

router.post('/google', googleLimiter, async (req, res) => {
  if (!googleClientId) {
    return res.status(500).json({
      error: 'GOOGLE_NOT_CONFIGURED',
      message: 'Server missing GOOGLE_CLIENT_ID. Ask the admin to set it in backend/.env.',
    });
  }

  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken : '';
  if (!idToken) return res.status(400).json({ error: 'MISSING_ID_TOKEN' });

  let email: string | undefined;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken, audience: googleClientId });
    const payload = ticket.getPayload();
    if (!payload?.email || !payload.email_verified) {
      return res.status(401).json({ error: 'EMAIL_NOT_VERIFIED' });
    }
    email = payload.email.toLowerCase();
  } catch {
    return res.status(401).json({ error: 'INVALID_ID_TOKEN' });
  }
  const user = await prisma.user.findFirst({
    where: { email, isActive: true },
  });
  if (!user) {
    return res.status(404).json({
      error: 'NO_ACCOUNT_FOR_EMAIL',
      message: `No account for ${email}. Ask your admin to add you.`,
    });
  }

  // Google has already verified this email — if we had this user sitting on
  // an unverified self-signup, flip them to verified on first Google sign-in.
  if (!user.emailVerifiedAt) {
    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerifiedAt: new Date() },
    });
  }

  const token = signToken({ userId: user.id, companyId: user.companyId, role: user.role });
  const company = await prisma.company.findUnique({
    where: { id: user.companyId }, select: { name: true },
  });
  res.json({
    token,
    user: {
      id: user.id, email: user.email, name: user.name, role: user.role,
      companyId: user.companyId, companyName: company?.name ?? null,
    },
  });
});

/* ─────────────── Password reset ───────────────
 *
 * Flow:
 *   1. POST /forgot-password { email } — always returns 200 so an attacker
 *      can't enumerate accounts. If the email matches an active user, we
 *      generate a 32-byte random secret, bcrypt it, and email the link.
 *   2. POST /reset-password { token, newPassword } — looks up the latest
 *      unconsumed token for the opaque secret, checks it, bumps the hash,
 *      and consumes the token so the link can't be replayed.
 *
 * Tokens expire after 60 minutes. Previous unconsumed tokens stay in the
 * table but the client only shows the most recent email's link, which is
 * the one that works; stale tokens expire on their own.
 */

const RESET_TOKEN_TTL_MIN = 60;

const forgotLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 5,
  keyBy: (req) => `forgot:ip:${clientIp(req)}`,
  message: 'Too many reset attempts from this network. Try again in 15 minutes.',
});

const forgotSchema = z.object({ email: z.string().email() });

router.post('/forgot-password', forgotLimiter, async (req, res) => {
  const parsed = forgotSchema.safeParse(req.body);
  if (!parsed.success) {
    // Still 200 — don't leak whether a string looks like an email we accept.
    return res.json({ ok: true });
  }
  const email = parsed.data.email.toLowerCase();
  const user = await prisma.user.findFirst({ where: { email, isActive: true } });
  if (user) {
    const secret = crypto.randomBytes(32).toString('hex');
    const tokenHash = bcrypt.hashSync(secret, 10);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MIN * 60 * 1000);
    await prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash, expiresAt },
    });
    const base = process.env.WEB_URL || 'http://localhost:3000';
    const link = `${base}/reset?token=${encodeURIComponent(secret)}&uid=${encodeURIComponent(user.id)}`;
    const body = resetEmailBody(user.name || 'there', link);
    await sendEmail({ to: user.email, subject: body.subject, text: body.text });
  }
  res.json({ ok: true });
});

const resetSchema = z.object({
  userId: z.string().min(1),
  token: z.string().min(16),
  newPassword: z.string().min(6).max(200),
});

router.post('/reset-password', forgotLimiter, async (req, res) => {
  const parsed = resetSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

  const { userId, token, newPassword } = parsed.data;
  const now = new Date();
  // Only look at the most recent unconsumed token for this user — older
  // links from earlier emails are stale on purpose.
  const row = await prisma.passwordResetToken.findFirst({
    where: { userId, consumedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: 'desc' },
  });
  if (!row) return res.status(400).json({ error: 'TOKEN_EXPIRED_OR_USED' });
  const ok = bcrypt.compareSync(token, row.tokenHash);
  if (!ok) return res.status(400).json({ error: 'INVALID_TOKEN' });

  const user = await prisma.user.findFirst({ where: { id: userId, isActive: true } });
  if (!user) return res.status(400).json({ error: 'INVALID_TOKEN' });

  const newHash = bcrypt.hashSync(newPassword, 10);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash: newHash } }),
    prisma.passwordResetToken.update({ where: { id: row.id }, data: { consumedAt: now } }),
    // Burn every other unconsumed token for this user so a parallel-issued
    // link can't resurrect access.
    prisma.passwordResetToken.updateMany({
      where: { userId: user.id, consumedAt: null, id: { not: row.id } },
      data: { consumedAt: now },
    }),
  ]);
  res.json({ ok: true });
});

/* ─────────────── Email verification ───────────────
 *
 * The /api/signup route already issues a 24-hour verification token and
 * emails the link. Here we accept that click and burn the token, and we
 * offer a resend endpoint for the "lost it in spam" case.
 */

const verifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 20,
  keyBy: (req) => `verify:ip:${clientIp(req)}`,
  message: 'Too many verification attempts. Try again in 15 minutes.',
});

const verifySchema = z.object({
  userId: z.string().min(1),
  token: z.string().min(16),
});

router.post('/verify-email', verifyLimiter, async (req, res) => {
  const parsed = verifySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

  const { userId, token } = parsed.data;
  const now = new Date();
  const user = await prisma.user.findFirst({ where: { id: userId, isActive: true } });
  if (!user) return res.status(400).json({ error: 'INVALID_TOKEN' });

  // Idempotent: once the user is verified, a replayed link is a harmless
  // no-op rather than a scary-looking expired-token error.
  if (user.emailVerifiedAt) return res.json({ ok: true });

  const row = await prisma.emailVerificationToken.findFirst({
    where: { userId, consumedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: 'desc' },
  });
  if (!row) return res.status(400).json({ error: 'TOKEN_EXPIRED_OR_USED' });
  if (!bcrypt.compareSync(token, row.tokenHash)) {
    return res.status(400).json({ error: 'INVALID_TOKEN' });
  }

  if (!user.emailVerifiedAt) {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: now },
      }),
      prisma.emailVerificationToken.update({
        where: { id: row.id },
        data: { consumedAt: now },
      }),
      prisma.emailVerificationToken.updateMany({
        where: { userId: user.id, consumedAt: null, id: { not: row.id } },
        data: { consumedAt: now },
      }),
    ]);
  }
  res.json({ ok: true });
});

const resendSchema = z.object({ email: z.string().email() });

router.post('/resend-verification', verifyLimiter, async (req, res) => {
  const parsed = resendSchema.safeParse(req.body);
  if (!parsed.success) return res.json({ ok: true });
  const email = parsed.data.email.toLowerCase();
  const user = await prisma.user.findFirst({ where: { email, isActive: true } });
  // Enumeration-safe: same 200 whether or not the user exists or is already
  // verified. If a user IS unverified and real, we issue a fresh token.
  if (user && !user.emailVerifiedAt) {
    const secret = crypto.randomBytes(32).toString('hex');
    const tokenHash = bcrypt.hashSync(secret, 10);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await prisma.emailVerificationToken.create({
      data: { userId: user.id, tokenHash, expiresAt },
    });
    const base = process.env.WEB_URL || 'http://localhost:3000';
    const link = `${base}/verify?token=${encodeURIComponent(secret)}&uid=${encodeURIComponent(user.id)}`;
    await sendEmail({
      to: user.email,
      subject: 'Verify your Baserastech Field Pharma email',
      text:
        `Hi ${user.name || 'there'},\n\n` +
        `Here's a fresh verification link, valid for 24 hours:\n\n${link}\n\n` +
        `— Baserastech Field Pharma`,
    });
  }
  res.json({ ok: true });
});

/* ─────────────── Change password (signed-in) ─────────────── */

const changeSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6).max(200),
});

router.post('/change-password', requireAuth, async (req, res) => {
  const parsed = changeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

  const user = await prisma.user.findUnique({ where: { id: req.auth!.userId } });
  if (!user || !user.isActive) return res.status(401).json({ error: 'Not signed in' });

  if (!bcrypt.compareSync(parsed.data.currentPassword, user.passwordHash)) {
    return res.status(400).json({ error: 'WRONG_CURRENT_PASSWORD' });
  }
  const newHash = bcrypt.hashSync(parsed.data.newPassword, 10);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: newHash } });
  res.json({ ok: true });
});

/* ─────────────── Current user ─────────────── */

router.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.auth!.userId },
    select: {
      id: true, email: true, name: true, role: true, phone: true,
      companyId: true, grade: true, employeeCode: true, managerId: true,
      pinSetAt: true,
      company: { select: { name: true } },
    },
  });
  // Hoist company name onto the user object so the web /more card can show
  // the human-readable company name instead of the opaque companyId slug.
  const flattened = user
    ? { ...user, companyName: user.company?.name ?? null, company: undefined }
    : null;
  res.json({ user: flattened });
});

export default router;
