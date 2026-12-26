import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import type { Prisma } from '@prisma/client';
import { clientIp, rateLimit } from './middleware/rateLimit';
import { prisma } from './lib/prisma';
import { errorHandler, recordSlowQuery, requestLogger } from './lib/logger';
import authRoutes from './routes/auth';
import userRoutes from './routes/users';
import attendanceRoutes from './routes/attendance';
import uploadRoutes from './routes/uploads';
import clientRoutes from './routes/clients';
import tourPlanRoutes from './routes/tour-plans';
import visitRoutes from './routes/visits';
import expenseRoutes from './routes/expenses';
import expensePolicyRoutes from './routes/expense-policies';
import sampleRoutes from './routes/samples';
import edetailRoutes from './routes/edetail';
import rcpaRoutes from './routes/rcpa';
import productRoutes from './routes/products';
import beatPlanRoutes from './routes/beat-plans';
import orderRoutes from './routes/orders';
import secondarySalesRoutes from './routes/secondary-sales';
import targetRoutes from './routes/targets';
import dashboardRoutes from './routes/dashboard';
import signupRoutes from './routes/signup';
import billingRoutes from './routes/billing';
import companyRoutes from './routes/company';
import dcrDayRoutes from './routes/dcr-days';
import reportRoutes from './routes/reports';
import notificationRoutes from './routes/notifications';
import adminLogRoutes from './routes/admin-logs';
import leaveRoutes from './routes/leaves';
import { holidaysRouter, quotaRouter } from './routes/holidays';
import complianceRoutes from './routes/compliance';
import auditRoutes from './routes/audit';

// Wire Prisma's query event stream into the slow-query logger. The threshold
// is read inside recordSlowQuery via env, so there's no double-sourcing.
const SLOW_QUERY_MS = Number(process.env.SLOW_QUERY_MS) || 250;
prisma.$on('query', (e: Prisma.QueryEvent) => {
  if (e.duration < SLOW_QUERY_MS) return;
  void recordSlowQuery({ durationMs: e.duration, query: e.query, params: e.params });
});

process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[uncaughtException]', err);
});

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
app.use(requestLogger);

// Basic security headers. The API serves JSON only; photo bytes live on S3
// and are reached via short-lived presigned URLs that the client <img>s
// directly, so we don't need a CSP or a static tree here.
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

app.get('/health', (_req, res) => res.json({ ok: true, service: 'fieldpharma-api' }));

// Deeper health: pings the DB with a trivial query. Used by uptime monitors
// to distinguish "node up" from "DB reachable". Treats any error as unhealthy.
app.get('/healthz', async (_req, res) => {
  try {
    await prisma.$queryRawUnsafe('SELECT 1');
    res.json({ ok: true, service: 'fieldpharma-api', db: 'up', at: new Date().toISOString() });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    res.status(503).json({ ok: false, db: 'down', error: msg });
  }
});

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
app.use('/api/products', productRoutes);
app.use('/api/beat-plans', beatPlanRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/secondary-sales', secondarySalesRoutes);
app.use('/api/targets', targetRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/company', companyRoutes);
app.use('/api/dcr-days', dcrDayRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin/logs', adminLogRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/holidays', holidaysRouter);
app.use('/api/leave-quotas', quotaRouter);
app.use('/api/compliance', complianceRoutes);
app.use('/api/audit', auditRoutes);

app.use(errorHandler);

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => {
  console.log(`FieldPharma API listening on http://localhost:${port}`);
});
