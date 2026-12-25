import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { OAuth2Client } from 'google-auth-library';
import { prisma } from '../lib/prisma';
import { signToken } from '../lib/jwt';
import { requireAuth } from '../middleware/auth';
import { clientIp, rateLimit } from '../middleware/rateLimit';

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

  const token = signToken({ userId: user.id, companyId: user.companyId, role: user.role });
  res.json({
    token,
    user: { id: user.id, email: user.email, name: user.name, role: user.role, companyId: user.companyId },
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

  const token = signToken({ userId: user.id, companyId: user.companyId, role: user.role });
  res.json({
    token,
    user: {
      id: user.id, email: user.email, name: user.name, role: user.role, companyId: user.companyId,
    },
  });
});

/* ─────────────── Current user ─────────────── */

router.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.auth!.userId },
    select: {
      id: true, email: true, name: true, role: true, phone: true,
      companyId: true, grade: true, employeeCode: true, managerId: true,
      pinSetAt: true,
    },
  });
  res.json({ user });
});

export default router;
