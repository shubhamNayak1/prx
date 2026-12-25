import { Router } from 'express';
import { z } from 'zod';
import { Role } from '@prisma/client';
import PDFDocument from 'pdfkit';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { dateOnly as dateOnlySchema, idString, parseQuery } from '../lib/queryValidation';

const router = Router();
router.use(requireAuth);

const dateOnly = (iso: string) => {
  // Parse "YYYY-MM-DD" into a UTC midnight Date suitable for @db.Date columns.
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
};

const upsertSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  workTypeI: z.enum(['INDP', 'JOINT', 'MEETING']).optional().nullable(),
  workTypeII: z.enum(['LOCAL', 'EX', 'OS']).optional().nullable(),
  placeOfWork: z.string().optional().nullable(),
  baseTownOnOs: z.string().optional().nullable(),
  routeNoInSvl: z.string().optional().nullable(),
  kmTravelled: z.number().optional().nullable(),
  dfrNo: z.number().int().optional().nullable(),
});

const dcrListQuery = z.object({
  from: dateOnlySchema.optional(),
  to: dateOnlySchema.optional(),
  userId: idString.optional(),
});

// GET /api/dcr-days?from=YYYY-MM-DD&to=YYYY-MM-DD[&userId=…]
router.get('/', async (req, res) => {
  const q = parseQuery(req.query, dcrListQuery, res);
  if (!q) return;
  const { from, to, userId } = q;

  let targetUserId = req.auth!.userId;
  if (userId && userId !== req.auth!.userId) {
    if (req.auth!.role === Role.FIELD_PERSON) {
      return res.status(403).json({ error: 'FIELD_PERSON_SELF_ONLY' });
    }
    // Managers / admin: must be in own company (admin can see anyone; manager
    // scope is enforced on the report route, not here — reads are cheap).
    const u = await prisma.user.findFirst({
      where: { id: userId, companyId: req.auth!.companyId },
      select: { id: true },
    });
    if (!u) return res.status(404).json({ error: 'User not found' });
    targetUserId = userId;
  }

  const where: any = { userId: targetUserId };
  if (from && to) where.date = { gte: dateOnly(from), lte: dateOnly(to) };

  const days = await prisma.dcrDay.findMany({
    where,
    orderBy: { date: 'asc' },
  });
  res.json({ days });
});

// PUT /api/dcr-days — upsert for the signed-in user and the given date.
router.put('/', async (req, res) => {
  const parsed = upsertSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten() });
  }
  const { date, ...rest } = parsed.data;
  const d = dateOnly(date);
  const day = await prisma.dcrDay.upsert({
    where: { userId_date: { userId: req.auth!.userId, date: d } },
    update: rest as any,
    create: {
      userId: req.auth!.userId,
      date: d,
      ...(rest as any),
    },
  });
  res.json({ day });
});

/**
 * DCR (Daily Call Report) PDF for one rep on one date. A field person can
 * only pull their own; managers and admin can pull anyone in their company.
 * The PDF mirrors what the rep would otherwise paste into a printed DCR
 * sheet: header (rep + date + HQ + work type), visits table, totals.
 */
router.get('/:date/pdf', async (req, res) => {
  const dateStr = req.params.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return res.status(400).json({ error: 'Invalid date format, expected YYYY-MM-DD' });
  }
  const queryUserId = typeof req.query.userId === 'string' ? req.query.userId : undefined;
  let targetUserId = req.auth!.userId;
  if (queryUserId && queryUserId !== req.auth!.userId) {
    if (req.auth!.role === Role.FIELD_PERSON) {
      return res.status(403).json({ error: 'FIELD_PERSON_SELF_ONLY' });
    }
    const u = await prisma.user.findFirst({
      where: { id: queryUserId, companyId: req.auth!.companyId },
      select: { id: true },
    });
    if (!u) return res.status(404).json({ error: 'User not found' });
    targetUserId = queryUserId;
  }

  const date = dateOnly(dateStr);
  const nextDay = new Date(date.getTime() + 24 * 3600_000);

  const [user, day, visits] = await Promise.all([
    prisma.user.findUnique({
      where: { id: targetUserId },
      select: { name: true, employeeCode: true, hq: true, grade: true },
    }),
    prisma.dcrDay.findUnique({
      where: { userId_date: { userId: targetUserId, date } },
    }),
    prisma.visit.findMany({
      where: {
        userId: targetUserId,
        checkInAt: { gte: date, lt: nextDay },
      },
      orderBy: { checkInAt: 'asc' },
      include: { client: { select: { name: true, type: true, city: true } } },
    }),
  ]);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="dcr-${user.employeeCode || targetUserId}-${dateStr}.pdf"`,
  );
  doc.pipe(res);

  // Header strip
  doc.fontSize(14).font('Helvetica-Bold').text('Daily Call Report', { align: 'center' });
  doc.moveDown(0.2);
  doc.fontSize(9).font('Helvetica').text('Baserastech Field Pharma', { align: 'center' });
  doc.moveDown(0.6);

  // Rep card
  const headerTop = doc.y;
  doc.fontSize(10).font('Helvetica-Bold').text(user.name, 40, headerTop);
  doc.font('Helvetica').fontSize(9).text(
    `${user.employeeCode ? user.employeeCode + ' · ' : ''}${user.grade ?? ''}${user.hq ? ' · ' + user.hq : ''}`,
    40,
    headerTop + 14,
  );
  doc.font('Helvetica-Bold').fontSize(10).text(`Date: ${dateStr}`, 400, headerTop, { width: 160, align: 'right' });
  doc.font('Helvetica').fontSize(9).text(
    `Work: ${[day?.workTypeI, day?.workTypeII].filter(Boolean).join(' / ') || '—'}`,
    400, headerTop + 14, { width: 160, align: 'right' },
  );
  doc.moveDown(2);

  // Day context row
  doc.fontSize(9).font('Helvetica');
  const ctx = [
    ['Place of work', day?.placeOfWork || '—'],
    ['Route / Area', day?.routeNoInSvl || '—'],
    ['Base town (OS)', day?.baseTownOnOs || '—'],
    ['Km travelled', day?.kmTravelled ? `${day.kmTravelled} km` : '—'],
    ['DFR #', day?.dfrNo ? String(day.dfrNo) : '—'],
  ];
  ctx.forEach(([k, v], i) => {
    const x = 40 + (i % 3) * 170;
    const y = doc.y + Math.floor(i / 3) * 16;
    doc.font('Helvetica-Bold').text(k + ':', x, y, { continued: true, width: 85 });
    doc.font('Helvetica').text(' ' + v, { width: 85 });
  });
  doc.moveDown(2);

  // Visits table
  doc.font('Helvetica-Bold').fontSize(11).text(`Calls (${visits.length})`);
  doc.moveDown(0.4);
  const cols = [
    { label: 'Time',   width: 45 },
    { label: 'Client', width: 150 },
    { label: 'Type',   width: 55 },
    { label: 'City',   width: 80 },
    { label: 'POB',    width: 55, align: 'right' as const },
    { label: 'Order',  width: 55, align: 'right' as const },
    { label: 'Joint',  width: 45 },
  ];
  // Header row
  let y = doc.y;
  const rowX = 40;
  doc.fontSize(9).font('Helvetica-Bold');
  let x = rowX;
  cols.forEach((c) => {
    doc.text(c.label, x, y, { width: c.width, align: c.align || 'left' });
    x += c.width;
  });
  y += 14;
  doc.moveTo(rowX, y - 2).lineTo(rowX + cols.reduce((s, c) => s + c.width, 0), y - 2).stroke();
  doc.font('Helvetica').fontSize(9);

  if (visits.length === 0) {
    doc.fillColor('#888').text('No calls on this date.', rowX, y + 4);
    doc.fillColor('black');
  } else {
    let pobSum = 0, orderSum = 0;
    for (const v of visits) {
      // Page break guard
      if (y > 760) { doc.addPage(); y = 40; }
      const time = new Date(v.checkInAt).toLocaleTimeString('en-IN', {
        hour: '2-digit', minute: '2-digit', hour12: false,
      });
      const row = [
        time,
        v.client.name,
        v.client.type,
        v.client.city ?? '',
        v.pobValue != null ? `₹${Number(v.pobValue).toFixed(0)}` : '',
        v.orderValue != null ? `₹${Number(v.orderValue).toFixed(0)}` : '',
        v.isJointWork ? (v.jointWorkApproved === true ? 'OK' : v.jointWorkApproved === false ? 'X' : '?') : '',
      ];
      pobSum += Number(v.pobValue ?? 0);
      orderSum += Number(v.orderValue ?? 0);
      x = rowX;
      row.forEach((cell, i) => {
        const c = cols[i];
        doc.text(cell, x, y, { width: c.width, align: c.align || 'left' });
        x += c.width;
      });
      y += 16;
    }
    // Totals row
    y += 2;
    doc.moveTo(rowX, y).lineTo(rowX + cols.reduce((s, c) => s + c.width, 0), y).stroke();
    y += 4;
    doc.font('Helvetica-Bold');
    x = rowX;
    const totalRow = ['', '', '', 'Total', `₹${pobSum.toFixed(0)}`, `₹${orderSum.toFixed(0)}`, ''];
    totalRow.forEach((cell, i) => {
      const c = cols[i];
      doc.text(cell, x, y, { width: c.width, align: c.align || 'left' });
      x += c.width;
    });
  }

  // Signature strip at bottom (A4 usable area ends around y=800 with 40pt margin)
  doc.font('Helvetica').fontSize(8).fillColor('#666');
  doc.text('_________________________', 40, 740);
  doc.text('Rep signature', 40, 755);
  doc.text('_________________________', 320, 740);
  doc.text('Manager signature', 320, 755);
  doc.text(`Generated ${new Date().toISOString()}`, 40, 780);
  doc.fillColor('black');

  doc.end();
});

export default router;
