import { Router } from 'express';
import { z } from 'zod';
import { Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';
import { belongsToCompany } from '../lib/s3';

const router = Router();
router.use(requireAuth);

const productSchema = z.object({
  sku: z.string().min(1).max(60),
  name: z.string().min(1).max(200),
  brandLine: z.string().max(80).optional().nullable(),
  composition: z.string().max(400).optional().nullable(),
  pack: z.string().max(80).optional().nullable(),
  dosage: z.string().max(120).optional().nullable(),
  indications: z.array(z.string().max(80)).max(20).optional(),
  therapy: z.string().max(60).optional().nullable(),
  mrpPaise: z.number().int().nonnegative().optional().nullable(),
  imageKeys: z.array(z.string().max(300)).max(10).optional(),
  isActive: z.boolean().optional(),
});

const updateSchema = productSchema.partial();

function cleanKeys(keys: string[] | undefined, companyId: string) {
  if (!keys) return [];
  for (const k of keys) {
    if (!belongsToCompany(k, companyId)) return null;
  }
  return keys;
}

// List — everyone in the tenant can read. Search by name/sku; filter by therapy and active flag.
router.get('/', async (req, res) => {
  const { q, therapy, activeOnly } = req.query as {
    q?: string;
    therapy?: string;
    activeOnly?: string;
  };
  const where: any = { companyId: req.auth!.companyId };
  if (activeOnly !== 'false') where.isActive = true;
  if (therapy) where.therapy = therapy;
  if (q) {
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { sku: { contains: q, mode: 'insensitive' } },
      { brandLine: { contains: q, mode: 'insensitive' } },
    ];
  }
  const products = await prisma.product.findMany({
    where,
    orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    take: 500,
  });
  res.json({ products });
});

router.get('/:id', async (req, res) => {
  const product = await prisma.product.findFirst({
    where: { id: req.params.id, companyId: req.auth!.companyId },
  });
  if (!product) return res.status(404).json({ error: 'Not found' });
  res.json({ product });
});

// Admin writes only — managers and FP are read-only.
router.post('/', requireRole(Role.ADMIN), async (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.issues });

  const keys = cleanKeys(parsed.data.imageKeys, req.auth!.companyId);
  if (keys === null) return res.status(400).json({ error: 'Invalid imageKeys' });

  const existing = await prisma.product.findFirst({
    where: { companyId: req.auth!.companyId, sku: parsed.data.sku },
    select: { id: true },
  });
  if (existing) return res.status(409).json({ error: 'SKU already exists' });

  const product = await prisma.product.create({
    data: {
      ...parsed.data,
      indications: parsed.data.indications ?? [],
      imageKeys: keys,
      companyId: req.auth!.companyId,
    },
  });
  res.status(201).json({ product });
});

router.patch('/:id', requireRole(Role.ADMIN), async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.issues });

  const current = await prisma.product.findFirst({
    where: { id: req.params.id, companyId: req.auth!.companyId },
  });
  if (!current) return res.status(404).json({ error: 'Not found' });

  if (parsed.data.imageKeys) {
    const keys = cleanKeys(parsed.data.imageKeys, req.auth!.companyId);
    if (keys === null) return res.status(400).json({ error: 'Invalid imageKeys' });
  }

  if (parsed.data.sku && parsed.data.sku !== current.sku) {
    const clash = await prisma.product.findFirst({
      where: { companyId: req.auth!.companyId, sku: parsed.data.sku, NOT: { id: current.id } },
      select: { id: true },
    });
    if (clash) return res.status(409).json({ error: 'SKU already exists' });
  }

  const product = await prisma.product.update({
    where: { id: current.id },
    data: parsed.data,
  });
  res.json({ product });
});

// Soft delete — keeps references from future orders intact. Set isActive=false.
router.delete('/:id', requireRole(Role.ADMIN), async (req, res) => {
  const current = await prisma.product.findFirst({
    where: { id: req.params.id, companyId: req.auth!.companyId },
  });
  if (!current) return res.status(404).json({ error: 'Not found' });
  const product = await prisma.product.update({
    where: { id: current.id },
    data: { isActive: false },
  });
  res.json({ product });
});

export default router;
