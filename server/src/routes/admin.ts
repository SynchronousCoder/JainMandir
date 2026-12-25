import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { authenticate, requireRole } from '../middleware/auth';
import { validate, wrap } from '../middleware/error';
import { HttpError } from '../utils/errors';
import { AdminUser, Settings, Counter, Receipt, CATEGORIES } from '../models';
import { dashboard, series } from '../services/reportService';
import { receiptsWorkbook, donorsWorkbook, summaryWorkbook } from '../services/excelService';
import { buildReceiptFilter, ensureCounter } from '../services/receiptService';
import { resolveRange } from '../utils/dates';
import { createBackup, listBackups, backupPath, buildBackupBuffer } from '../services/backupService';
import fs from 'fs';

export const dashboardRouter = Router();
dashboardRouter.use(authenticate, requireRole('ADMIN'));
dashboardRouter.get('/', wrap(async (req, res) => res.json(await dashboard(resolveRange(req.query)))));

export const reportsRouter = Router();
reportsRouter.use(authenticate, requireRole('ADMIN'));
reportsRouter.get('/series', wrap(async (req, res) => {
  const group = String(req.query.group);
  if (!['day', 'month', 'year', 'category', 'donor'].includes(group)) throw new HttpError(400, 'Invalid group');
  res.json(await series(group as any, resolveRange(req.query)));
}));
const sendXlsx = async (res: any, wb: any, name: string) => {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  await wb.xlsx.write(res); res.end();
};
reportsRouter.get('/export/receipts', wrap(async (req, res) => sendXlsx(res, await receiptsWorkbook(buildReceiptFilter(req.query)), 'receipts.xlsx')));
reportsRouter.get('/export/donors', wrap(async (_req, res) => sendXlsx(res, await donorsWorkbook(), 'donors.xlsx')));
reportsRouter.get('/export/summary', wrap(async (req, res) => sendXlsx(res, await summaryWorkbook(resolveRange(req.query)), 'donation-summary.xlsx')));

// ---- Users
export const usersRouter = Router();
usersRouter.use(authenticate, requireRole('ADMIN'));
const pw = z.string().min(8, 'Password must be at least 8 characters').max(100);
const publicUser = (u: any) => ({ id: u._id, name: u.name, username: u.username, role: u.role, active: u.active, lastLogin: u.lastLogin, createdAt: u.createdAt });
usersRouter.get('/', wrap(async (_req, res) => res.json((await AdminUser.find().sort({ createdAt: 1 }).lean()).map(publicUser))));
usersRouter.post('/', validate(z.object({ name: z.string().trim().min(1), username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/), password: pw, role: z.enum(['ADMIN', 'OPERATOR']) })), wrap(async (req, res) => {
  const { password, ...rest } = req.body;
  res.status(201).json(publicUser(await AdminUser.create({ ...rest, passwordHash: await bcrypt.hash(password, 12) })));
}));
usersRouter.put('/:id', validate(z.object({ name: z.string().trim().min(1).optional(), role: z.enum(['ADMIN', 'OPERATOR']).optional(), active: z.boolean().optional(), password: pw.optional() })), wrap(async (req, res) => {
  const u = await AdminUser.findById(req.params.id);
  if (!u) throw new HttpError(404, 'User not found');
  const { password, ...rest } = req.body;
  const demoting = (rest.role && rest.role !== 'ADMIN') || rest.active === false;
  if (demoting && u.role === 'ADMIN' && u.active) {
    if ((await AdminUser.countDocuments({ role: 'ADMIN', active: true, _id: { $ne: u._id } })) === 0) throw new HttpError(409, 'At least one active admin is required');
  }
  u.set(rest); if (password) u.passwordHash = await bcrypt.hash(password, 12);
  await u.save(); res.json(publicUser(u));
}));

// ---- Settings
export const settingsRouter = Router();
settingsRouter.use(authenticate);
const img = z.string().max(2_800_000).refine((s) => s === '' || /^data:image\/(png|jpeg|jpg);base64,/.test(s), 'Must be a PNG or JPEG image');
const getSettings = async () => (await Settings.findById('main').lean()) ?? (await Settings.create({ _id: 'main' })).toObject();
settingsRouter.get('/', wrap(async (req, res) => {
  const s: any = await getSettings();
  const c = await Counter.findById('receiptNumber').lean();
  res.json({ ...s, currentReceiptNumber: c?.sequenceValue ?? 0, nextReceiptNumber: (c?.sequenceValue ?? s.startingReceiptNumber - 1) + 1 });
}));
settingsRouter.put('/', requireRole('ADMIN'), validate(z.object({
  organizationName: z.string().trim().min(1).max(200), headerText: z.string().trim().max(200), registrationNumber: z.string().trim().max(60),
  address: z.string().trim().max(300), logo: img.optional(), signature: img.optional(),
  startingReceiptNumber: z.number().int().min(1).optional(), currentReceiptNumber: z.number().int().min(0).optional(),
  defaultCategory: z.enum(CATEGORIES).optional(), defaultReceiptDate: z.enum(['TODAY', 'BLANK']).optional(),
})), wrap(async (req, res) => {
  const { currentReceiptNumber, ...rest } = req.body;
  await Settings.updateOne({ _id: 'main' }, { $set: rest }, { upsert: true });
  if (currentReceiptNumber !== undefined) {
    const last = await Receipt.findOne().sort({ receiptNumber: -1 }).select('receiptNumber').lean();
    const c = await Counter.findById('receiptNumber').lean();
    const floor = Math.max(last?.receiptNumber ?? 0, c?.sequenceValue ?? 0);
    if (currentReceiptNumber < floor) throw new HttpError(409, `Current receipt number cannot be lower than ${floor} (numbers are never reused)`);
    await Counter.updateOne({ _id: 'receiptNumber' }, { $set: { sequenceValue: currentReceiptNumber } }, { upsert: true });
  } else await ensureCounter();
  res.json(await getSettings());
}));

// ---- Backups
export const backupRouter = Router();
backupRouter.use(authenticate, requireRole('ADMIN'));
const persistentDisk = () => !process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME;
backupRouter.get('/', wrap(async (_req, res) => res.json({ persistent: persistentDisk(), items: persistentDisk() ? await listBackups() : [] })));
// Works everywhere: builds the backup in memory and streams it to the admin's browser.
backupRouter.get('/download', wrap(async (_req, res) => {
  const { name, buffer } = await buildBackupBuffer();
  res.setHeader('Content-Type', 'application/gzip'); res.setHeader('Content-Disposition', `attachment; filename="${name}"`); res.send(buffer);
}));
backupRouter.post('/', wrap(async (_req, res) => {
  if (!persistentDisk()) throw new HttpError(400, 'This server has no persistent disk. Use "Download backup now" and/or Atlas Cloud Backup.');
  res.status(201).json(await createBackup());
}));
backupRouter.get('/:name', wrap(async (req, res) => {
  const p = backupPath(req.params.name as string);
  if (!p || !fs.existsSync(p)) throw new HttpError(404, 'Backup not found');
  res.download(p);
}));
