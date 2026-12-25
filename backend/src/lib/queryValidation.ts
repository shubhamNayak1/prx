import type { Response } from 'express';
import { z } from 'zod';

/**
 * Parse a request's query string against a zod schema. On failure, writes a
 * 400 with the first issue and returns null; the handler should just return
 * if that happens. Trim-to-undefined behaviour means `?userId=` (empty) is
 * treated as absent, which is how the frontend routinely sends "no filter".
 */
export function parseQuery<T extends z.ZodTypeAny>(
  query: unknown,
  schema: T,
  res: Response,
): z.infer<T> | null {
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(query as Record<string, unknown>)) {
    if (typeof v === 'string' && v.trim() === '') continue;
    cleaned[k] = v;
  }
  const parsed = schema.safeParse(cleaned);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    res.status(400).json({
      error: 'INVALID_QUERY',
      message: first ? `${first.path.join('.') || 'query'}: ${first.message}` : 'Invalid query',
    });
    return null;
  }
  return parsed.data;
}

/** YYYY-MM-DD, no time. */
export const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'must be YYYY-MM-DD');

/** Full ISO date-time, as the frontend's toISOString() produces. */
export const isoDateTime = z
  .string()
  .refine((s) => !Number.isNaN(new Date(s).getTime()), 'must be a valid ISO date');

/** cuid-shaped (what prisma @default(cuid()) emits) plus legacy cuid2-ish. */
export const idString = z
  .string()
  .min(10)
  .max(40)
  .regex(/^[a-z0-9]+$/i, 'must be a valid id');

/** YYYY-MM for monthly reports. Rejects month > 12 or 0. */
export const monthString = z
  .string()
  .regex(/^\d{4}-\d{2}$/, 'must be YYYY-MM')
  .refine(
    (s) => {
      const m = Number(s.slice(5, 7));
      return m >= 1 && m <= 12;
    },
    { message: 'must be YYYY-MM with a valid month (01-12)' },
  );
