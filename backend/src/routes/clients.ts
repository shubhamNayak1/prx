import { Router } from 'express';
import { z } from 'zod';
import { ClientSegment, ClientType, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

// Default monthly call frequency per grade — used when callFrequency is null.
// Admin can override on any client by setting callFrequency explicitly.
const DEFAULT_FREQ_BY_GRADE: Record<string, number> = { A: 4, B: 2, C: 1 };

export function freqForClient(c: { grade?: string | null; callFrequency?: number | null }): number {
  if (c.callFrequency != null) return c.callFrequency;
  if (c.grade && DEFAULT_FREQ_BY_GRADE[c.grade]) return DEFAULT_FREQ_BY_GRADE[c.grade];
  return 0;
}

router.get('/', async (req, res) => {
  const search = (req.query.q as string | undefined)?.trim();
  const type = req.query.type as ClientType | undefined;
  const pincode = (req.query.pincode as string | undefined)?.trim();
  const segmentQ = req.query.segment as string | undefined;
  const gradeQ = req.query.grade as string | undefined;
  const excludeIdsCsv = (req.query.excludeIds as string | undefined)?.trim();
  const excludeIds = excludeIdsCsv ? excludeIdsCsv.split(',').filter(Boolean) : [];

  const where: any = { companyId: req.auth!.companyId };
  if (type) where.type = type;
  if (search) where.name = { contains: search, mode: 'insensitive' };
  if (pincode) where.pincode = pincode;
  if (segmentQ && ['CORE', 'SUPPORT', 'PROSPECT'].includes(segmentQ)) where.segment = segmentQ;
  if (gradeQ && ['A', 'B', 'C'].includes(gradeQ)) where.grade = gradeQ;
  if (excludeIds.length) where.id = { notIn: excludeIds };

  const clients = await prisma.client.findMany({
    where,
    orderBy: { name: 'asc' },
    take: 500,
  });
  res.json({ clients });
});

router.get('/:id', async (req, res) => {
  const client = await prisma.client.findFirst({
    where: { id: req.params.id, companyId: req.auth!.companyId },
  });
  if (!client) return res.status(404).json({ error: 'Not found' });
  res.json({ client });
});

const clientSchema = z.object({
  name: z.string().min(1),
  type: z.nativeEnum(ClientType),
  speciality: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  pincode: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email().optional().or(z.literal('').transform(() => undefined)),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  // Segmentation: anyone can set segment (behaviour tag). Grade + frequency
  // belong to management and are gated below.
  segment: z.nativeEnum(ClientSegment).optional().nullable(),
  grade: z.enum(['A', 'B', 'C']).optional().nullable(),
  callFrequency: z.number().int().min(0).max(31).optional().nullable(),
});

// Grade and callFrequency are management-level fields: only Admin and Regional
// Manager can set them. FP and SM edits silently strip these fields (we do not
// 403 so reps can still update phone/address). Frontend hides the inputs.
function stripManagementFields<T extends { grade?: unknown; callFrequency?: unknown }>(
  body: T,
  role: Role,
): T {
  if (role === Role.ADMIN || role === Role.REGIONAL_MANAGER) return body;
  const { grade: _g, callFrequency: _f, ...rest } = body;
  return rest as T;
}

router.post('/', async (req, res) => {
  const parsed = clientSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  }
  const data = stripManagementFields(parsed.data, req.auth!.role);
  const client = await prisma.client.create({
    data: {
      ...data,
      companyId: req.auth!.companyId,
      createdById: req.auth!.userId,
    },
  });
  res.status(201).json({ client });
});

router.patch('/:id', async (req, res) => {
  const parsed = clientSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });
  const target = await prisma.client.findFirst({
    where: { id: req.params.id, companyId: req.auth!.companyId },
  });
  if (!target) return res.status(404).json({ error: 'Not found' });
  const data = stripManagementFields(parsed.data, req.auth!.role);
  const client = await prisma.client.update({ where: { id: target.id }, data });
  res.json({ client });
});

export default router;
