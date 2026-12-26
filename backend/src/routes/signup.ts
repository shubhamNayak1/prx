import { randomBytes } from 'crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { TRIAL_DAYS, addDays } from '../lib/billing';
import { clientIp, rateLimit } from '../middleware/rateLimit';
import { sendEmail } from '../lib/email';

/**
 * Company self-registration.
 *
 * The signed-in admin signs in with Google using the admin email entered
 * here, so we don't verify the email ourselves — Google does that on first
 * sign-in. The password hash we stamp is a random 32 bytes that nobody
 * ever learns; the admin never uses password login, and the legacy
 * /api/auth/login route stays available for dev/testing with its own seed
 * password.
 */

const router = Router();

const registerByIp = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  keyBy: (req) => `register:ip:${clientIp(req)}`,
  message: 'Too many registrations from this network. Please try again later.',
});

const registerSchema = z.object({
  companyName: z.string().min(2).max(120),
  gstin: z.string().length(15).optional(),
  adminName: z.string().min(1).max(80),
  adminEmail: z.string().email(),
});

router.post('/', registerByIp, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  }
  const { companyName, gstin, adminName } = parsed.data;
  const adminEmail = parsed.data.adminEmail.toLowerCase();

  const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (existing) {
    return res.status(409).json({
      error: 'EMAIL_ALREADY_REGISTERED',
      message: `${adminEmail} is already attached to another company. Use a different email, or sign in with that one.`,
    });
  }

  const now = new Date();
  const trialEndsAt = addDays(now, TRIAL_DAYS);
  // Random unguessable password hash — the admin signs in via Google, not
  // via /api/auth/login.
  const randomPassword = randomBytes(32).toString('hex');

  const company = await prisma.company.create({
    data: {
      name: companyName,
      gstin,
      billingEmail: adminEmail,
      subscription: {
        create: {
          status: 'TRIAL',
          trialEndsAt,
          currentPeriodStart: now,
          currentPeriodEnd: trialEndsAt,
        },
      },
      users: {
        create: {
          name: adminName,
          email: adminEmail,
          passwordHash: bcrypt.hashSync(randomPassword, 10),
          role: Role.ADMIN,
        },
      },
    },
    include: {
      users: { select: { id: true, email: true, name: true, role: true } },
      subscription: { select: { status: true, trialEndsAt: true } },
    },
  });

  // Seed the new tenant with sensible defaults for leaves and holidays.
  // Admin can edit any of this from /settings before the team starts using
  // leave tracking.
  await seedLeaveDefaults(company.id, now.getFullYear());

  // Send verification email — a 24-hour single-use token with the same
  // shape as the password-reset token. The admin can't sign in until this
  // link is clicked, so we don't hand back a session here.
  const admin = company.users[0];
  const secret = randomBytes(32).toString('hex');
  const tokenHash = bcrypt.hashSync(secret, 10);
  const expiresAt = addDays(now, 1);
  await prisma.emailVerificationToken.create({
    data: { userId: admin.id, tokenHash, expiresAt },
  });
  const base = process.env.WEB_URL || 'http://localhost:3000';
  const link = `${base}/verify?token=${encodeURIComponent(secret)}&uid=${encodeURIComponent(admin.id)}`;
  await sendEmail({
    to: admin.email,
    subject: 'Verify your Baserastech Field Pharma admin email',
    text:
      `Hi ${admin.name},\n\n` +
      `Welcome to Baserastech Field Pharma. Click the link below within 24 hours ` +
      `to verify this is really your email and activate your admin account:\n\n${link}\n\n` +
      `After verifying, sign in with Google using ${admin.email}, or use "Forgot ` +
      `password" to set a password you can type in.\n\n` +
      `— Baserastech Field Pharma`,
  });

  res.status(201).json({
    company: { id: company.id, name: company.name },
    admin,
    subscription: company.subscription,
    next: 'Check your inbox for a verification link.',
  });
});

async function seedLeaveDefaults(companyId: string, currentYear: number) {
  // Seed the current year and the next one so a tenant signing up in Dec
  // still has an annual calendar ready for Jan.
  const defaults: Array<[string, number]> = [
    ['CASUAL', 12], ['SICK', 10], ['EARNED', 15], ['COMP_OFF', 0], ['LOP', 0],
  ];
  for (const year of [currentYear, currentYear + 1]) {
    for (const [type, days] of defaults) {
      await prisma.leaveQuota.upsert({
        where: { companyId_year_type: { companyId, year, type: type as never } },
        update: {},
        create: { companyId, year, type: type as never, days },
      });
    }
  }

  // 2027 India gazetted holidays — same list as the migration backfill.
  // Only insert when the record of the day is missing, so re-running is safe.
  const h2027: Array<[string, string]> = [
    ['2027-01-26', 'Republic Day'],
    ['2027-03-02', 'Holi'],
    ['2027-03-19', 'Good Friday'],
    ['2027-04-14', 'Ambedkar Jayanti'],
    ['2027-05-01', 'Labour Day'],
    ['2027-05-20', 'Eid al-Fitr'],
    ['2027-07-28', 'Eid al-Adha'],
    ['2027-08-15', 'Independence Day'],
    ['2027-08-25', 'Raksha Bandhan'],
    ['2027-09-03', 'Janmashtami'],
    ['2027-10-02', 'Gandhi Jayanti'],
    ['2027-10-08', 'Dussehra'],
    ['2027-10-29', 'Diwali'],
    ['2027-11-15', 'Guru Nanak Jayanti'],
    ['2027-12-25', 'Christmas Day'],
  ];
  for (const [dateStr, name] of h2027) {
    const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
    const date = new Date(Date.UTC(y, m - 1, d));
    await prisma.holiday.upsert({
      where: { companyId_date: { companyId, date } },
      update: {},
      create: { companyId, date, name, isOptional: false },
    });
  }
}

export default router;
