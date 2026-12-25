import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { ClientType, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }, // 2 MB cap — ~20k rows of plain CSV
});

const monthRegex = /^\d{4}-\d{2}-01$/;

function toMonthDate(iso: string): Date {
  const [y, m] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, 1));
}

type ParsedRow = {
  rowNumber: number;
  sku: string;
  quantity: number;
  unitPricePaise: number;
};

// Strict CSV parser: first line is the header (case-insensitive). Required
// columns: sku, quantity, unit_price_rs. Extra columns are ignored. Any bad
// row stops the parse — we return up to 5 error strings so the admin can
// fix the file and retry.
function parseCsv(buf: Buffer): { rows: ParsedRow[]; errors: string[] } {
  const text = buf.toString('utf-8').replace(/\r\n?/g, '\n').trim();
  if (!text) return { rows: [], errors: ['File is empty.'] };

  const lines = text.split('\n');
  const header = lines[0].split(',').map((s) => s.trim().toLowerCase());
  const required = ['sku', 'quantity', 'unit_price_rs'];
  const missing = required.filter((r) => !header.includes(r));
  if (missing.length) {
    return { rows: [], errors: [`Missing column(s): ${missing.join(', ')}. Expected header: sku,quantity,unit_price_rs`] };
  }
  const iSku = header.indexOf('sku');
  const iQty = header.indexOf('quantity');
  const iPrice = header.indexOf('unit_price_rs');

  const rows: ParsedRow[] = [];
  const errors: string[] = [];
  const seenSku = new Set<string>();

  for (let i = 1; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim()) continue;
    const cells = raw.split(',').map((s) => s.trim());
    const sku = cells[iSku];
    const qStr = cells[iQty];
    const pStr = cells[iPrice];
    const rowNo = i + 1;

    if (!sku) { errors.push(`Row ${rowNo}: sku is blank.`); if (errors.length >= 5) break; continue; }
    if (seenSku.has(sku)) { errors.push(`Row ${rowNo}: duplicate sku "${sku}".`); if (errors.length >= 5) break; continue; }

    const q = Number(qStr);
    if (!Number.isInteger(q) || q < 1 || q > 10_000_000) {
      errors.push(`Row ${rowNo}: quantity "${qStr}" must be a positive whole number.`);
      if (errors.length >= 5) break;
      continue;
    }
    const p = Number(pStr);
    if (!Number.isFinite(p) || p < 0 || p > 10_000_000) {
      errors.push(`Row ${rowNo}: unit_price_rs "${pStr}" must be a non-negative number.`);
      if (errors.length >= 5) break;
      continue;
    }
    seenSku.add(sku);
    rows.push({ rowNumber: rowNo, sku, quantity: q, unitPricePaise: Math.round(p * 100) });
  }

  return { rows, errors };
}

const uploadBodySchema = z.object({
  stockistId: z.string().min(1),
  month: z.string().regex(monthRegex),
});

router.post('/upload', requireRole(Role.ADMIN), upload.single('file'), async (req, res) => {
  const parsed = uploadBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  }
  if (!req.file) return res.status(400).json({ error: 'File is required (field name "file").' });

  const { stockistId, month } = parsed.data;

  const stockist = await prisma.client.findFirst({
    where: { id: stockistId, companyId: req.auth!.companyId },
    select: { id: true, type: true },
  });
  if (!stockist) return res.status(404).json({ error: 'Stockist not found' });
  if (stockist.type !== ClientType.STOCKIST) {
    return res.status(400).json({ error: 'CLIENT_NOT_STOCKIST' });
  }

  const { rows, errors } = parseCsv(req.file.buffer);
  if (errors.length) return res.status(400).json({ error: 'CSV_INVALID', details: errors });
  if (rows.length === 0) return res.status(400).json({ error: 'CSV_EMPTY' });

  // Resolve SKU → product. Any missing SKU stops the whole upload.
  const skus = rows.map((r) => r.sku);
  const products = await prisma.product.findMany({
    where: { companyId: req.auth!.companyId, sku: { in: skus } },
    select: { id: true, sku: true, isActive: true },
  });
  const bySku = new Map(products.map((p) => [p.sku, p]));
  const unknown = rows.filter((r) => !bySku.has(r.sku)).map((r) => `Row ${r.rowNumber}: SKU "${r.sku}" is not in the catalog.`);
  if (unknown.length) return res.status(400).json({ error: 'SKU_NOT_FOUND', details: unknown.slice(0, 5) });

  const monthDate = toMonthDate(month);

  // Replace semantics: nuke prior rows for this stockist+month, insert new.
  // Wrapped in a transaction so a mid-upload crash can't leave a half-month.
  const inserted = await prisma.$transaction(async (tx) => {
    await tx.secondarySale.deleteMany({
      where: { companyId: req.auth!.companyId, stockistId, month: monthDate },
    });
    const data = rows.map((r) => ({
      companyId: req.auth!.companyId,
      stockistId,
      productId: bySku.get(r.sku)!.id,
      month: monthDate,
      quantity: r.quantity,
      unitPricePaise: r.unitPricePaise,
      totalPaise: r.quantity * r.unitPricePaise,
      uploadedBy: req.auth!.userId,
    }));
    await tx.secondarySale.createMany({ data });
    return data.length;
  });

  const totalPaise = rows.reduce((s, r) => s + r.quantity * r.unitPricePaise, 0);
  res.status(201).json({ inserted, totalPaise, month });
});

const listQuery = z.object({
  stockistId: z.string().optional(),
  productId: z.string().optional(),
  month: z.string().regex(monthRegex).optional(),
});

router.get('/', async (req, res) => {
  const q = listQuery.safeParse(req.query);
  if (!q.success) return res.status(400).json({ error: 'Invalid query' });

  const where: any = { companyId: req.auth!.companyId };
  if (q.data.stockistId) where.stockistId = q.data.stockistId;
  if (q.data.productId) where.productId = q.data.productId;
  if (q.data.month) where.month = toMonthDate(q.data.month);

  const rows = await prisma.secondarySale.findMany({
    where,
    orderBy: [{ month: 'desc' }, { stockistId: 'asc' }],
    include: {
      stockist: { select: { id: true, name: true, city: true } },
      product: { select: { id: true, name: true, sku: true } },
    },
    take: 2000,
  });
  res.json({ rows });
});

// Monthly summary — totals per product + per stockist for a given month.
router.get('/summary', async (req, res) => {
  const month = req.query.month as string | undefined;
  if (!month || !monthRegex.test(month)) {
    return res.status(400).json({ error: 'month query (YYYY-MM-01) is required' });
  }
  const monthDate = toMonthDate(month);
  const rows = await prisma.secondarySale.findMany({
    where: { companyId: req.auth!.companyId, month: monthDate },
    include: {
      product: { select: { id: true, name: true, sku: true } },
      stockist: { select: { id: true, name: true } },
    },
  });
  const byProduct = new Map<string, { productId: string; name: string; sku: string; qty: number; totalPaise: number }>();
  const byStockist = new Map<string, { stockistId: string; name: string; qty: number; totalPaise: number }>();
  let grandTotal = 0;
  for (const r of rows) {
    grandTotal += r.totalPaise;
    const p = byProduct.get(r.productId) ?? {
      productId: r.productId, name: r.product.name, sku: r.product.sku, qty: 0, totalPaise: 0,
    };
    p.qty += r.quantity; p.totalPaise += r.totalPaise;
    byProduct.set(r.productId, p);
    const s = byStockist.get(r.stockistId) ?? {
      stockistId: r.stockistId, name: r.stockist.name, qty: 0, totalPaise: 0,
    };
    s.qty += r.quantity; s.totalPaise += r.totalPaise;
    byStockist.set(r.stockistId, s);
  }
  res.json({
    month,
    grandTotalPaise: grandTotal,
    rowCount: rows.length,
    byProduct: Array.from(byProduct.values()).sort((a, b) => b.totalPaise - a.totalPaise),
    byStockist: Array.from(byStockist.values()).sort((a, b) => b.totalPaise - a.totalPaise),
  });
});

export default router;
