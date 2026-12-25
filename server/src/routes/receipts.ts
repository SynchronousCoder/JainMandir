import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Receipt, AuditLog, Settings, Counter, CATEGORIES } from '../models';
import { authenticate, requireRole } from '../middleware/auth';
import { validate, wrap } from '../middleware/error';
import { HttpError } from '../utils/errors';
import { amountToWords } from '../utils/words';
import { dateOnly, istToday } from '../utils/dates';
import { createReceipt, updateReceipt, cancelReceipt, buildReceiptFilter } from '../services/receiptService';
import { renderReceiptPdf } from '../services/pdfService';
import { sendReceiptEmail, emailEnabled } from '../services/mailService';

const r = Router();
r.use(authenticate);

const mobile = z.string().trim().regex(/^$|^[0-9+\- ]{7,15}$/, 'Invalid mobile number').optional().default('');
const receiptSchema = z.object({
  receiptDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Invalid date').optional(),
  donor: z.object({
    name: z.string().trim().min(1, 'Donor name is required').max(120),
    fatherOrHusbandName: z.string().trim().max(120).optional().default(''),
    address: z.string().trim().max(300).optional().default(''),
    mobileNumber: mobile,
    email: z.string().trim().toLowerCase().max(120).refine((v) => v === '' || z.string().email().safeParse(v).success, 'Invalid email address').optional().default(''),
  }),
  donationCategory: z.enum(CATEGORIES),
  donationDescription: z.string().trim().max(300).optional().default(''),
  amount: z.number().int('Amount must be a whole number').positive('Amount must be greater than zero').max(1_000_000_000),
  amountInWords: z.string().trim().max(300).optional(),
  receivedBy: z.string().trim().max(100).optional().default(''),
});
const toInput = (b: z.infer<typeof receiptSchema>) => ({
  ...b,
  receiptDate: dateOnly(b.receiptDate || istToday()),
  amountInWords: b.amountInWords || amountToWords(b.amount),
});

r.get('/', wrap(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const sortable = ['receiptNumber', 'receiptDate', 'amount', 'donor.name', 'donationCategory', 'status'];
  const sortBy = sortable.includes(String(req.query.sortBy)) ? String(req.query.sortBy) : 'receiptNumber';
  const dir = req.query.sortDir === 'asc' ? 1 : -1;
  const filter = buildReceiptFilter(req.query);
  const [items, total] = await Promise.all([
    Receipt.find(filter).sort({ [sortBy]: dir, _id: dir }).skip((page - 1) * limit).limit(limit).lean(),
    Receipt.countDocuments(filter),
  ]);
  res.json({ items, total, page, limit, pages: Math.ceil(total / limit) });
}));

r.get('/:id', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Receipt not found');
  const doc = await Receipt.findById(req.params.id).lean();
  if (!doc) throw new HttpError(404, 'Receipt not found');
  res.json(doc);
}));

r.post('/', validate(receiptSchema), wrap(async (req, res) => {
  const key = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'].slice(0, 100) : undefined;
  const { receipt, replayed } = await createReceipt(toInput(req.body), { id: req.user!.id, name: req.user!.name }, key);
  res.status(replayed ? 200 : 201).json({ receipt, replayed });
}));

r.put('/:id', requireRole('ADMIN'), validate(receiptSchema), wrap(async (req, res) => {
  res.json(await updateReceipt(req.params.id as string, toInput(req.body), { id: req.user!.id, name: req.user!.name }));
}));

r.post('/:id/cancel', requireRole('ADMIN'), validate(z.object({ reason: z.string().trim().min(3, 'A cancellation reason is required').max(300) })), wrap(async (req, res) => {
  res.json(await cancelReceipt(req.params.id as string, req.body.reason, { id: req.user!.id, name: req.user!.name }));
}));

r.get('/:id/audit', requireRole('ADMIN'), wrap(async (req, res) => {
  res.json(await AuditLog.find({ receiptId: req.params.id }).sort({ timestamp: -1 }).lean());
}));

r.get('/:id/pdf', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Receipt not found');
  const rec = await Receipt.findById(req.params.id).lean();
  if (!rec) throw new HttpError(404, 'Receipt not found');
  const org = (await Settings.findById('main').lean()) ?? (await Settings.create({ _id: 'main' })).toObject();
  const duplicate = req.query.duplicate === '1' || req.query.duplicate === 'true';
  const size = req.query.size === 'A4' ? 'A4' : 'A5';
  const pdf = await renderReceiptPdf(rec as any, org as any, { duplicate, size });
  const name = `receipt-${rec.receiptNumber}${duplicate ? '-duplicate' : ''}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="${name}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(pdf);
}));

r.get('/email/status', wrap(async (_req, res) => res.json({ enabled: emailEnabled() })));

r.post('/:id/email', validate(z.object({ to: z.string().trim().email('Invalid email address').optional(), duplicate: z.boolean().optional() })), wrap(async (req, res) => {
  const rec = await Receipt.findById(req.params.id).lean();
  if (!rec) throw new HttpError(404, 'Receipt not found');
  const to = req.body.to || rec.donor?.email;
  if (!to) throw new HttpError(400, 'No email address on this receipt — enter one');
  const org: any = (await Settings.findById('main').lean()) ?? (await Settings.create({ _id: 'main' })).toObject();
  const pdf = await renderReceiptPdf(rec as any, org, { duplicate: !!req.body.duplicate, size: 'A5' });
  await sendReceiptEmail({ to, orgName: org.organizationName, receiptNumber: rec.receiptNumber, donorName: rec.donor!.name, amount: rec.amount, pdf, duplicate: req.body.duplicate });
  res.json({ sent: true, to });
}));

/** Preview an unsaved receipt, showing the next receipt number (not reserved until saved). */
r.post('/preview/pdf', validate(receiptSchema), wrap(async (req, res) => {
  const input = toInput(req.body);
  const org = (await Settings.findById('main').lean()) ?? (await Settings.create({ _id: 'main' })).toObject();
  const c = await Counter.findById('receiptNumber').lean();
  const pdf = await renderReceiptPdf({ ...input, receiptNumber: (c?.sequenceValue ?? 0) + 1, status: 'ACTIVE' } as any, org as any, { size: 'A5' });
  res.setHeader('Content-Type', 'application/pdf'); res.send(pdf);
}));

export default r;
