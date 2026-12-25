import { Router } from 'express';
import { z } from 'zod';
import { ClientType, OrderStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

async function subtreeIds(companyId: string, rootUserId: string, role: Role): Promise<string[]> {
  if (role === Role.FIELD_PERSON) return [rootUserId];
  const all = await prisma.user.findMany({
    where: { companyId, isActive: true },
    select: { id: true, managerId: true },
  });
  const ids = new Set<string>();
  if (role === Role.ADMIN) {
    for (const u of all) ids.add(u.id);
  } else {
    const collect = (m: string) => {
      for (const u of all) if (u.managerId === m) { ids.add(u.id); collect(u.id); }
    };
    collect(rootUserId);
  }
  return Array.from(ids);
}

async function isDescendant(companyId: string, managerId: string, targetId: string) {
  if (managerId === targetId) return true;
  const all = await prisma.user.findMany({
    where: { companyId, isActive: true },
    select: { id: true, managerId: true },
  });
  const subtree = new Set<string>();
  const walk = (m: string) => { for (const u of all) if (u.managerId === m) { subtree.add(u.id); walk(u.id); } };
  walk(managerId);
  return subtree.has(targetId);
}

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

router.get('/', async (req, res) => {
  const { from, to, status, userId, clientId } = req.query as Record<string, string | undefined>;
  const where: any = { companyId: req.auth!.companyId };

  const ids = await subtreeIds(req.auth!.companyId, req.auth!.userId, req.auth!.role);
  if (userId) where.userId = userId;
  else where.userId = { in: ids };
  if (clientId) where.clientId = clientId;
  if (status) where.status = status;
  if (from && to) where.orderDate = { gte: new Date(from), lte: new Date(to) };

  const orders = await prisma.order.findMany({
    where,
    orderBy: { orderDate: 'desc' },
    include: {
      client: { select: { id: true, name: true, type: true } },
      user: { select: { id: true, name: true } },
      items: {
        include: { product: { select: { id: true, name: true, sku: true } } },
      },
    },
    take: 200,
  });
  res.json({ orders });
});

router.get('/:id', async (req, res) => {
  const order = await prisma.order.findFirst({
    where: { id: req.params.id, companyId: req.auth!.companyId },
    include: {
      client: { select: { id: true, name: true, type: true, phone: true, city: true } },
      user: { select: { id: true, name: true } },
      items: { include: { product: true } },
    },
  });
  if (!order) return res.status(404).json({ error: 'Not found' });
  res.json({ order });
});

const itemSchema = z.object({
  productId: z.string(),
  quantity: z.number().int().positive().max(100000),
});
const createSchema = z.object({
  clientId: z.string(),
  orderDate: dateOnly.optional(),
  notes: z.string().max(400).optional(),
  actionLat: z.number().optional(),
  actionLng: z.number().optional(),
  items: z.array(itemSchema).min(1).max(100),
});

// FP creates DRAFT. Only chemists/stockists qualify.
router.post('/', requireRole(Role.FIELD_PERSON), async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });

  const { clientId, orderDate, notes, actionLat, actionLng, items } = parsed.data;

  const client = await prisma.client.findFirst({
    where: { id: clientId, companyId: req.auth!.companyId },
    select: { id: true, type: true },
  });
  if (!client) return res.status(404).json({ error: 'Client not found' });
  if (client.type !== ClientType.CHEMIST && client.type !== ClientType.STOCKIST) {
    return res.status(400).json({ error: 'CLIENT_NOT_ORDERABLE' });
  }

  // Resolve product MRPs now so the order carries a frozen snapshot.
  const products = await prisma.product.findMany({
    where: {
      companyId: req.auth!.companyId,
      id: { in: items.map((i) => i.productId) },
      isActive: true,
    },
    select: { id: true, mrpPaise: true },
  });
  const byId = new Map(products.map((p) => [p.id, p]));
  if (byId.size !== new Set(items.map((i) => i.productId)).size) {
    return res.status(400).json({ error: 'UNKNOWN_OR_INACTIVE_PRODUCT' });
  }

  let total = 0;
  const itemRows = items.map((i) => {
    const p = byId.get(i.productId)!;
    const unit = p.mrpPaise ?? 0;
    const line = unit * i.quantity;
    total += line;
    return { productId: i.productId, quantity: i.quantity, unitPricePaise: unit, lineTotalPaise: line };
  });

  const order = await prisma.order.create({
    data: {
      companyId: req.auth!.companyId,
      userId: req.auth!.userId,
      clientId,
      orderDate: orderDate ? new Date(orderDate) : new Date(),
      notes,
      actionLat,
      actionLng,
      totalPaise: total,
      items: { create: itemRows },
    },
    include: { items: true },
  });
  res.status(201).json({ order });
});

// FP edits own DRAFT/REJECTED order items — replaces items & recomputes total.
const patchSchema = z.object({
  notes: z.string().max(400).optional(),
  items: z.array(itemSchema).min(1).max(100).optional(),
});

router.patch('/:id', async (req, res) => {
  const parsed = patchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

  const order = await prisma.order.findFirst({
    where: { id: req.params.id, companyId: req.auth!.companyId },
  });
  if (!order) return res.status(404).json({ error: 'Not found' });
  if (order.userId !== req.auth!.userId && req.auth!.role !== Role.ADMIN) {
    return res.status(403).json({ error: 'NOT_OWNER' });
  }
  if (order.status !== OrderStatus.DRAFT && order.status !== OrderStatus.REJECTED) {
    return res.status(409).json({ error: 'LOCKED' });
  }

  const data: any = {};
  if (parsed.data.notes !== undefined) data.notes = parsed.data.notes;

  let updated;
  if (parsed.data.items) {
    const products = await prisma.product.findMany({
      where: {
        companyId: req.auth!.companyId,
        id: { in: parsed.data.items.map((i) => i.productId) },
        isActive: true,
      },
      select: { id: true, mrpPaise: true },
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    if (byId.size !== new Set(parsed.data.items.map((i) => i.productId)).size) {
      return res.status(400).json({ error: 'UNKNOWN_OR_INACTIVE_PRODUCT' });
    }
    let total = 0;
    const rows = parsed.data.items.map((i) => {
      const unit = byId.get(i.productId)!.mrpPaise ?? 0;
      const line = unit * i.quantity;
      total += line;
      return { productId: i.productId, quantity: i.quantity, unitPricePaise: unit, lineTotalPaise: line };
    });
    await prisma.orderItem.deleteMany({ where: { orderId: order.id } });
    updated = await prisma.order.update({
      where: { id: order.id },
      data: { ...data, totalPaise: total, items: { create: rows } },
      include: { items: true },
    });
  } else {
    updated = await prisma.order.update({ where: { id: order.id }, data });
  }

  res.json({ order: updated });
});

router.post('/:id/submit', requireRole(Role.FIELD_PERSON), async (req, res) => {
  const order = await prisma.order.findFirst({
    where: { id: req.params.id, companyId: req.auth!.companyId },
  });
  if (!order) return res.status(404).json({ error: 'Not found' });
  if (order.userId !== req.auth!.userId) return res.status(403).json({ error: 'NOT_OWNER' });
  if (order.status !== OrderStatus.DRAFT && order.status !== OrderStatus.REJECTED) {
    return res.status(409).json({ error: 'ALREADY_SUBMITTED' });
  }
  const updated = await prisma.order.update({
    where: { id: order.id },
    data: { status: OrderStatus.SUBMITTED },
  });
  res.json({ order: updated });
});

const reviewSchema = z.object({ status: z.enum(['APPROVED', 'REJECTED']) });
router.patch(
  '/:id/review',
  requireRole(Role.ADMIN, Role.SENIOR_MANAGER, Role.REGIONAL_MANAGER),
  async (req, res) => {
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid input' });

    const order = await prisma.order.findFirst({
      where: { id: req.params.id, companyId: req.auth!.companyId },
    });
    if (!order) return res.status(404).json({ error: 'Not found' });

    const ok = req.auth!.role === Role.ADMIN
      ? true
      : await isDescendant(req.auth!.companyId, req.auth!.userId, order.userId);
    if (!ok) return res.status(403).json({ error: 'NOT_YOUR_SUBTREE' });

    if (order.status !== OrderStatus.SUBMITTED) {
      return res.status(409).json({ error: 'NOT_PENDING_REVIEW' });
    }
    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        status: parsed.data.status === 'APPROVED' ? OrderStatus.APPROVED : OrderStatus.REJECTED,
        approvedBy: req.auth!.userId,
      },
    });
    res.json({ order: updated });
  },
);

// Mark as delivered — admin typically does this once the stockist/chemist has
// received the shipment. Doesn't change totals.
router.post(
  '/:id/deliver',
  requireRole(Role.ADMIN, Role.SENIOR_MANAGER, Role.REGIONAL_MANAGER),
  async (req, res) => {
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, companyId: req.auth!.companyId },
    });
    if (!order) return res.status(404).json({ error: 'Not found' });
    if (order.status !== OrderStatus.APPROVED) {
      return res.status(409).json({ error: 'NOT_APPROVED_YET' });
    }
    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { status: OrderStatus.DELIVERED, deliveredAt: new Date() },
    });
    res.json({ order: updated });
  },
);

router.delete('/:id', async (req, res) => {
  const order = await prisma.order.findFirst({
    where: { id: req.params.id, companyId: req.auth!.companyId },
  });
  if (!order) return res.status(404).json({ error: 'Not found' });
  if (req.auth!.role !== Role.ADMIN) {
    if (order.userId !== req.auth!.userId) return res.status(403).json({ error: 'Forbidden' });
    if (order.status !== OrderStatus.DRAFT && order.status !== OrderStatus.REJECTED) {
      return res.status(409).json({ error: 'LOCKED' });
    }
  }
  await prisma.order.delete({ where: { id: order.id } });
  res.status(204).end();
});

export default router;
