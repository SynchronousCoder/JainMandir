process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-test-secret';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { connectDb } from '../db';
import { createApp } from '../app';
import { seedAdmin } from './seedAdmin';
import { amountToWords } from '../utils/words';
import { createBackup, restoreBackup } from '../services/backupService';
import { config } from '../config';

let n = 0; const ok = (m: string) => console.log(`  ✓ ${m} (${++n})`);
(async () => {
  config.backupDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-'));
  const rs = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await connectDb(rs.getUri('t'));
  await seedAdmin('admin', 'Passw0rd!x');
  const server = createApp().listen(0); const base = `http://127.0.0.1:${(server.address() as any).port}/api`;
  const call = async (p: string, o: any = {}, token?: string) => {
    const res = await fetch(base + p, { ...o, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(o.headers || {}) }, body: o.body && typeof o.body !== 'string' ? JSON.stringify(o.body) : o.body });
    return res;
  };
  const json = async (p: string, o?: any, t?: string) => { const r = await call(p, o, t); return { status: r.status, body: await r.json().catch(() => null) }; };

  assert.equal(amountToWords(500), 'Five Hundred Rupees Only');
  assert.equal(amountToWords(1), 'One Rupee Only');
  assert.equal(amountToWords(1234567), 'Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven Rupees Only'); ok('amount in words (Indian system)');

  assert.equal((await json('/receipts')).status, 401); ok('unauthenticated rejected');
  assert.equal((await json('/auth/login', { method: 'POST', body: { username: 'admin', password: 'nope' } })).status, 401);
  const login = await json('/auth/login', { method: 'POST', body: { username: 'admin', password: 'Passw0rd!x' } });
  const T = login.body.token; assert.ok(T); ok('login + JWT');

  const op = await json('/users', { method: 'POST', body: { name: 'Op', username: 'op1', password: 'Operator#123', role: 'OPERATOR' } }, T);
  assert.equal(op.status, 201); assert.equal(op.body.passwordHash, undefined);
  const OT = (await json('/auth/login', { method: 'POST', body: { username: 'op1', password: 'Operator#123' } })).body.token;
  assert.equal((await json('/settings', { method: 'PUT', body: {} }, OT)).status, 403);
  assert.equal((await json('/receipts', { method: 'POST', body: { donor: { name: 'X', email: 'bad' }, donationCategory: 'Other', amount: 5 } }, T)).status, 400);
  assert.equal((await json('/dashboard', {}, OT)).status, 403); ok('operator blocked from admin areas');

  const mk = (i: number, extra: any = {}) => ({ donor: { name: `Donor ${i % 5}`, mobileNumber: `98000000${i % 5}`, address: 'Delhi' }, donationCategory: 'Monthly Donation', amount: 100 * (i + 1), receivedBy: 'Op', ...extra });
  assert.equal((await json('/receipts', { method: 'POST', body: { ...mk(1), amount: 0 } }, OT)).status, 400);
  assert.equal((await json('/receipts', { method: 'POST', body: { ...mk(1), donor: { name: '' } } }, OT)).status, 400); ok('validation');

  const results = await Promise.all(Array.from({ length: 40 }, (_, i) => json('/receipts', { method: 'POST', body: mk(i) }, i % 2 ? OT : T)));
  assert.ok(results.every((r) => r.status === 201), JSON.stringify(results.find((r) => r.status !== 201)));
  const nums = results.map((r) => r.body.receipt.receiptNumber).sort((a, b) => a - b);
  assert.deepEqual(nums, Array.from({ length: 40 }, (_, i) => i + 1)); ok('40 concurrent receipts → unique sequential numbers 1..40');

  const key = { 'Idempotency-Key': 'abc-123' };
  const [a, b] = await Promise.all([json('/receipts', { method: 'POST', body: mk(1), headers: key }, T), json('/receipts', { method: 'POST', body: mk(1), headers: key }, T)]);
  assert.equal(a.body.receipt.receiptNumber, b.body.receipt.receiptNumber); assert.equal(await mongoose.connection.collection('receipts').countDocuments(), 41); ok('double-submit with same idempotency key creates one receipt');

  const donors = (await json('/donors?limit=100', {}, T)).body; assert.equal(donors.total, 5); ok('donors de-duplicated (5 profiles for 41 receipts)');
  const sug = (await json('/donors/suggest?q=980000002', {}, T)).body; assert.equal(sug.length, 1);
  const sug2 = (await json('/donors/suggest?q=donor 3', {}, T)).body; assert.equal(sug2[0].name, 'Donor 3'); ok('donor suggestions by mobile and name');

  const before = (await json('/dashboard', {}, T)).body.cards;
  const victim = results[39].body.receipt; // amount 4000
  assert.equal((await json(`/receipts/${victim._id}/cancel`, { method: 'POST', body: { reason: 'x' } }, T)).status, 400);
  assert.equal((await json(`/receipts/${victim._id}/cancel`, { method: 'POST', body: { reason: 'Entered wrongly' } }, OT)).status, 403);
  assert.equal((await json(`/receipts/${victim._id}/cancel`, { method: 'POST', body: { reason: 'Entered wrongly' } }, T)).status, 200);
  const after = (await json('/dashboard', {}, T)).body.cards;
  assert.equal(before.totalDonations - after.totalDonations, victim.amount); assert.equal(after.totalReceipts, before.totalReceipts); ok('cancel excludes from totals, keeps record');
  assert.equal((await json(`/receipts/${results[1].body.receipt._id}/email`, { method: 'POST', body: {} }, T)).status, 400);
  assert.equal((await json(`/receipts/${results[1].body.receipt._id}/email`, { method: 'POST', body: { to: 'a@b.co' } }, T)).status, 503); ok('email: needs address; reports unconfigured SMTP clearly');
  const nxt = await json('/receipts', { method: 'POST', body: mk(2) }, T); assert.equal(nxt.body.receipt.receiptNumber, 42); ok('cancelled number never reused');
  assert.equal((await json(`/receipts?status=CANCELLED`, {}, T)).body.total, 1); ok('cancelled receipts remain searchable');
  assert.equal((await json(`/receipts/${victim._id}`, { method: 'PUT', body: mk(1) }, T)).status, 409); ok('cancelled receipts cannot be edited');

  const target = results[0].body.receipt;
  const up = await json(`/receipts/${target._id}`, { method: 'PUT', body: { ...mk(0), amount: 777 } }, T);
  assert.equal(up.body.amount, 777); assert.equal(up.body.receiptNumber, target.receiptNumber);
  const audit = (await json(`/receipts/${target._id}/audit`, {}, T)).body;
  assert.deepEqual(audit.map((x: any) => x.action).sort(), ['CREATE', 'UPDATE']);
  assert.equal(audit.find((x: any) => x.action === 'UPDATE').previous.amount, target.amount); ok('edit recorded in audit log with previous values');
  const dtotals = await mongoose.connection.collection('donors').aggregate([{ $group: { _id: null, t: { $sum: '$totalDonations' } } }]).toArray();
  const rtotals = await mongoose.connection.collection('receipts').aggregate([{ $match: { status: 'ACTIVE' } }, { $group: { _id: null, t: { $sum: '$amount' } } }]).toArray();
  assert.equal(dtotals[0].t, rtotals[0].t); ok('donor stats reconcile with active receipts');

  assert.equal((await json('/receipts?q=Donor 1&limit=5&sortBy=amount&sortDir=asc', {}, T)).body.items.length, 5);
  assert.equal((await json('/receipts?q=42', {}, T)).body.items[0].receiptNumber, 42);
  assert.equal((await json('/receipts?minAmount=3900&maxAmount=4000', {}, T)).body.total, 2); ok('search / filters / pagination');

  for (const q of ['', '?duplicate=1', '?size=A4&duplicate=1']) {
    const r = await call(`/receipts/${target._id}/pdf${q}`, {}, T); const buf = Buffer.from(await r.arrayBuffer());
    assert.equal(buf.subarray(0, 4).toString(), '%PDF'); assert.ok(buf.length > 2000);
    if (!q) fs.writeFileSync(path.join(os.tmpdir(), 'sample-receipt.pdf'), buf);
    if (q === '?duplicate=1') fs.writeFileSync(path.join(os.tmpdir(), 'sample-duplicate.pdf'), buf);
  } ok('PDF (A5, duplicate, A4) generated');

  const x = await call('/reports/export/receipts', {}, T); const xb = Buffer.from(await x.arrayBuffer()); assert.equal(xb.subarray(0, 2).toString(), 'PK');
  const ExcelJS = (await import('exceljs')).default; const wb = new ExcelJS.Workbook(); await wb.xlsx.load(xb as any);
  const ws = wb.getWorksheet('Receipts')!; const statuses: string[] = []; ws.eachRow((r, i) => { if (i > 1) statuses.push(String(r.getCell(13).value)); });
  assert.ok(statuses.includes('CANCELLED')); ok('Excel export includes cancelled rows marked CANCELLED');
  assert.equal((await call('/reports/export/donors', {}, T)).status, 200); assert.equal((await call('/reports/export/summary', {}, T)).status, 200);
  assert.equal((await call('/reports/export/receipts', {}, OT)).status, 403); ok('donor/summary export; operator blocked from export');

  const s = await json('/settings', { method: 'PUT', body: { organizationName: 'Test Org', headerText: 'h', registrationNumber: 'R', address: 'A', currentReceiptNumber: 10 } }, T);
  assert.equal(s.status, 409); ok('counter cannot be moved backwards');

  const bk = await createBackup(); const counts = bk.counts.receipts; await mongoose.connection.collection('receipts').deleteMany({});
  await restoreBackup(path.join(config.backupDir, bk.name));
  assert.equal(await mongoose.connection.collection('receipts').countDocuments(), counts); ok(`backup & restore (${counts} receipts)`);

  server.close(); await mongoose.disconnect(); await rs.stop();
  console.log(`\nAll ${n} checks passed. Sample PDFs: ${os.tmpdir()}/sample-receipt.pdf, sample-duplicate.pdf`);
})().catch((e) => { console.error('FAILED:', e); process.exit(1); });
