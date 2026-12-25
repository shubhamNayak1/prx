import { randomUUID } from 'crypto';
import { AsyncLocalStorage } from 'async_hooks';
import type { Request, Response, NextFunction } from 'express';
import { prisma } from './prisma';

/** Per-request store so the Prisma query hook can stamp slow-query rows with
 *  the tenant that triggered them. Set by requestLogger, read by
 *  recordSlowQuery. Unauthenticated requests leave companyId undefined. */
const requestStore = new AsyncLocalStorage<{ companyId?: string }>();
export function withRequestStore<T>(ctx: { companyId?: string }, fn: () => T): T {
  return requestStore.run(ctx, fn);
}

/**
 * Lightweight request / error / slow-query logging.
 *
 * Design notes:
 *  - Stdout gets EVERY request as one line, so `tail -f` or docker logs show
 *    the live stream. Includes the requestId so the admin can correlate with
 *    an ErrorLog row shown in the UI.
 *  - DB only takes 5xx errors and slow queries. 2xx / 4xx are too chatty to
 *    store; if a route misbehaves the stdout stream is still there.
 *  - A ring prune keeps either table below LOG_RING_MAX rows. The prune
 *    runs at most every PRUNE_EVERY_MS via a counter, so it doesn't fire on
 *    every request.
 */

const SLOW_REQUEST_MS = Number(process.env.SLOW_REQUEST_MS) || 2000;
const LOG_RING_MAX = Number(process.env.LOG_RING_MAX) || 2000;
const PRUNE_EVERY_MS = 60_000;

declare module 'express-serve-static-core' {
  interface Request {
    requestId?: string;
    startedAt?: number;
  }
}

/** Attach requestId + startedAt; emit one stdout line on finish. The whole
 *  request handler runs inside an AsyncLocalStorage context so downstream
 *  Prisma queries can be tagged with the caller's companyId. Auth has not
 *  run yet here, so the ctx starts empty; requireAuth back-fills it. */
export function requestLogger(req: Request, res: Response, next: NextFunction) {
  req.requestId = randomUUID();
  req.startedAt = Date.now();
  res.setHeader('X-Request-Id', req.requestId);

  res.on('finish', () => {
    const ms = Date.now() - (req.startedAt ?? Date.now());
    const slow = ms >= SLOW_REQUEST_MS;
    const line = `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms rid=${req.requestId}${slow ? ' SLOW' : ''}`;
    if (res.statusCode >= 500 || slow) {
      console.warn(line);
    } else {
      console.log(line);
    }
  });

  requestStore.run({}, next);
}

/** Called by requireAuth once it has decoded the JWT: puts the tenant into
 *  the current async context so the Prisma query hook can read it. */
export function tagCurrentRequestCompany(companyId: string) {
  const ctx = requestStore.getStore();
  if (ctx) ctx.companyId = companyId;
}

/** Global error handler: logs stack to stdout and persists a row. */
export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  const e = err as Error & { status?: number };
  const status = typeof e.status === 'number' ? e.status : 500;
  const message = e.message || 'Internal server error';
  const stack = (e.stack || '').slice(0, 4096);

  console.error(
    `[${new Date().toISOString()}] ERROR ${req.method} ${req.originalUrl} ` +
    `rid=${req.requestId} — ${message}\n${stack}`,
  );

  if (status >= 500) {
    void recordError({
      requestId: req.requestId,
      companyId: req.auth?.companyId,
      userId: req.auth?.userId,
      method: req.method,
      path: req.originalUrl,
      status,
      message,
      stack,
      ip: (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() || req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  if (!res.headersSent) {
    res.status(status).json({ error: message });
  }
}

export async function recordError(input: {
  requestId?: string;
  companyId?: string;
  userId?: string;
  method: string;
  path: string;
  status: number;
  message: string;
  stack?: string;
  ip?: string;
  userAgent?: string;
}): Promise<void> {
  try {
    await prisma.errorLog.create({ data: input });
    void maybePruneErrors();
  } catch (e) {
    console.error('[logger] failed to persist ErrorLog', e);
  }
}

export async function recordSlowQuery(input: {
  durationMs: number;
  query: string;
  params?: string;
}): Promise<void> {
  try {
    const companyId = requestStore.getStore()?.companyId;
    await prisma.slowQueryLog.create({
      data: {
        companyId,
        durationMs: input.durationMs,
        query: input.query.slice(0, 2048),
        params: input.params?.slice(0, 2048),
      },
    });
    void maybePruneSlow();
  } catch (e) {
    console.error('[logger] failed to persist SlowQueryLog', e);
  }
}

let lastErrPrune = 0;
async function maybePruneErrors() {
  const now = Date.now();
  if (now - lastErrPrune < PRUNE_EVERY_MS) return;
  lastErrPrune = now;
  const count = await prisma.errorLog.count();
  if (count <= LOG_RING_MAX) return;
  const overflow = count - LOG_RING_MAX;
  const victims = await prisma.errorLog.findMany({
    orderBy: { at: 'asc' },
    take: overflow,
    select: { id: true },
  });
  if (victims.length > 0) {
    await prisma.errorLog.deleteMany({ where: { id: { in: victims.map((v) => v.id) } } });
  }
}

let lastSlowPrune = 0;
async function maybePruneSlow() {
  const now = Date.now();
  if (now - lastSlowPrune < PRUNE_EVERY_MS) return;
  lastSlowPrune = now;
  const count = await prisma.slowQueryLog.count();
  if (count <= LOG_RING_MAX) return;
  const overflow = count - LOG_RING_MAX;
  const victims = await prisma.slowQueryLog.findMany({
    orderBy: { at: 'asc' },
    take: overflow,
    select: { id: true },
  });
  if (victims.length > 0) {
    await prisma.slowQueryLog.deleteMany({ where: { id: { in: victims.map((v) => v.id) } } });
  }
}
