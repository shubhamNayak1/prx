import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { clientIp, rateLimit } from './middleware/rateLimit';
import authRoutes from './routes/auth';
import userRoutes from './routes/users';
import attendanceRoutes from './routes/attendance';
import uploadRoutes, { UPLOAD_DIR } from './routes/uploads';
import clientRoutes from './routes/clients';
import tourPlanRoutes from './routes/tour-plans';
import visitRoutes from './routes/visits';
import expenseRoutes from './routes/expenses';
import expensePolicyRoutes from './routes/expense-policies';
import sampleRoutes from './routes/samples';
import edetailRoutes from './routes/edetail';
import rcpaRoutes from './routes/rcpa';
import dashboardRoutes from './routes/dashboard';
import signupRoutes from './routes/signup';
import billingRoutes from './routes/billing';
import companyRoutes from './routes/company';
import dcrDayRoutes from './routes/dcr-days';
import reportRoutes from './routes/reports';
import notificationRoutes from './routes/notifications';

const app = express();

// Trust the first proxy hop (Render / nginx / Cloudflare) so req.ip and
// x-forwarded-for reflect the real client, which the rate limiter keys off.
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  cors({
    origin: process.env.CORS_ORIGIN || '*',
    credentials: true,
    exposedHeaders: ['Content-Disposition'],
  }),
);
app.use(express.json({ limit: '5mb' }));

// Basic security headers. We don't need a CSP here — the API serves JSON and
// one static /uploads tree — so this is kept to the headers that matter for
// an API: no MIME sniffing, no framing, strict referrer, and HSTS once the
// deploy is behind HTTPS.
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

app.get('/health', (_req, res) => res.json({ ok: true, service: 'fieldpharma-api' }));

// Default per-IP rate limit on every /api route. Auth routes layer their own
// stricter limits on top. 600/min covers a busy field rep + light background
// polling without ever noticing the ceiling; an attacker brute-forcing a
// list endpoint hits it fast.
const apiLimiter = rateLimit({
  windowMs: 60_000,
  max: 600,
  keyBy: clientIp,
  message: 'Too many requests.',
});
app.use('/api', apiLimiter);

app.use('/api/signup', signupRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/tour-plans', tourPlanRoutes);
app.use('/api/visits', visitRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/expense-policies', expensePolicyRoutes);
app.use('/api/samples', sampleRoutes);
app.use('/api/edetail', edetailRoutes);
app.use('/api/rcpa', rcpaRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/company', companyRoutes);
app.use('/api/dcr-days', dcrDayRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/notifications', notificationRoutes);

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => {
  console.log(`FieldPharma API listening on http://localhost:${port}`);
});
