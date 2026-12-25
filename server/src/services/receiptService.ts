import mongoose, { ClientSession } from 'mongoose';
import { Receipt, Donor, Counter, AuditLog, Settings } from '../models';
import { HttpError } from '../utils/errors';

export interface ReceiptInput {
  receiptDate: Date;
  donor: { name: string; fatherOrHusbandName?: string; address?: string; mobileNumber?: string; email?: string };
  donationCategory: string;
  donationDescription?: string;
  amount: number;
  amountInWords: string;
  receivedBy?: string;
}
export interface Actor { id: mongoose.Types.ObjectId; name: string }

const COUNTER_ID = 'receiptNumber';

/** Initialise counter from latest receipt / configured starting number. Safe to call repeatedly. */
export async function ensureCounter() {
  const last = await Receipt.findOne().sort({ receiptNumber: -1 }).select('receiptNumber').lean();
  const settings = await Settings.findById('main').lean();
  const start = (settings?.startingReceiptNumber ?? 1) - 1;
  const base = Math.max(last?.receiptNumber ?? 0, start);
  await Counter.updateOne({ _id: COUNTER_ID }, { $setOnInsert: { sequenceValue: base } }, { upsert: true });
  // never let the counter lag behind an existing receipt
  await Counter.updateOne({ _id: COUNTER_ID, sequenceValue: { $lt: base } }, { $set: { sequenceValue: base } });
}

async function nextNumber(session: ClientSession) {
  const c = await Counter.findOneAndUpdate({ _id: COUNTER_ID }, { $inc: { sequenceValue: 1 } }, { returnDocument: 'after', upsert: true, session });
  return c!.sequenceValue;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function resolveDonor(d: ReceiptInput['donor'], session: ClientSession) {
  const mobile = (d.mobileNumber || '').trim();
  let donor = null;
  if (mobile) donor = await Donor.findOne({ mobileNumber: mobile }).session(session);
  if (!donor) {
    donor = await Donor.findOne({
      name: new RegExp(`^${esc(d.name.trim())}$`, 'i'),
      address: new RegExp(`^${esc((d.address || '').trim())}$`, 'i'),
      ...(mobile ? { mobileNumber: { $in: ['', mobile] } } : {}),
    }).session(session);
  }
  if (donor) {
    donor.name = d.name; donor.fatherOrHusbandName = d.fatherOrHusbandName || donor.fatherOrHusbandName;
    donor.address = d.address || donor.address; if (mobile) donor.mobileNumber = mobile;
    if (d.email) donor.email = d.email;
    await donor.save({ session });
    return donor;
  }
  const [created] = await Donor.create([{ ...d }] as any, { session });
  return created;
}

export async function recomputeDonorStats(donorId: mongoose.Types.ObjectId | undefined | null, session: ClientSession) {
  if (!donorId) return;
  const [agg] = await Receipt.aggregate([
    { $match: { donorId, status: 'ACTIVE' } },
    { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 }, last: { $max: '$receiptDate' } } },
  ]).session(session);
  await Donor.updateOne({ _id: donorId }, { $set: { totalDonations: agg?.total ?? 0, totalReceipts: agg?.count ?? 0, lastDonationDate: agg?.last ?? null } }, { session });
}

const snap = (r: any) => {
  const o = r.toObject ? r.toObject() : r;
  const { _id, __v, createdAt, updatedAt, ...rest } = o;
  return JSON.parse(JSON.stringify(rest));
};

export async function createReceipt(input: ReceiptInput, actor: Actor, idempotencyKey?: string) {
  if (idempotencyKey) {
    const existing = await Receipt.findOne({ idempotencyKey });
    if (existing) return { receipt: existing, replayed: true };
  }
  const session = await mongoose.startSession();
  try {
    let result: any;
    await session.withTransaction(async () => {
      const donor = await resolveDonor(input.donor, session);
      const receiptNumber = await nextNumber(session);
      const [receipt] = await Receipt.create([{
        ...input, receiptNumber, donorId: donor._id, idempotencyKey, createdBy: actor.id,
      }] as any, { session });
      await recomputeDonorStats(donor._id, session);
      await AuditLog.create([{ receiptId: receipt._id, receiptNumber, action: 'CREATE', previous: null, updated: snap(receipt), performedBy: actor.id, performedByName: actor.name }] as any, { session });
      result = receipt;
    });
    return { receipt: result, replayed: false };
  } catch (e: any) {
    if (idempotencyKey && e?.code === 11000) {
      const existing = await Receipt.findOne({ idempotencyKey });
      if (existing) return { receipt: existing, replayed: true };
    }
    throw e;
  } finally { await session.endSession(); }
}

export async function updateReceipt(id: string, input: ReceiptInput, actor: Actor) {
  const session = await mongoose.startSession();
  try {
    let result: any;
    await session.withTransaction(async () => {
      const receipt = await Receipt.findById(id).session(session);
      if (!receipt) throw new HttpError(404, 'Receipt not found');
      if (receipt.status === 'CANCELLED') throw new HttpError(409, 'Cancelled receipts cannot be edited');
      const previous = snap(receipt);
      const oldDonorId = receipt.donorId;
      const donor = await resolveDonor(input.donor, session);
      receipt.set({ ...input, donorId: donor._id });
      await receipt.save({ session });
      await recomputeDonorStats(donor._id, session);
      if (oldDonorId && !oldDonorId.equals(donor._id)) await recomputeDonorStats(oldDonorId, session);
      await AuditLog.create([{ receiptId: receipt._id, receiptNumber: receipt.receiptNumber, action: 'UPDATE', previous, updated: snap(receipt), performedBy: actor.id, performedByName: actor.name }] as any, { session });
      result = receipt;
    });
    return result;
  } finally { await session.endSession(); }
}

export async function cancelReceipt(id: string, reason: string, actor: Actor) {
  const session = await mongoose.startSession();
  try {
    let result: any;
    await session.withTransaction(async () => {
      const receipt = await Receipt.findById(id).session(session);
      if (!receipt) throw new HttpError(404, 'Receipt not found');
      if (receipt.status === 'CANCELLED') throw new HttpError(409, 'Receipt is already cancelled');
      const previous = snap(receipt);
      receipt.status = 'CANCELLED'; receipt.cancelReason = reason; receipt.cancelledAt = new Date();
      await receipt.save({ session });
      await recomputeDonorStats(receipt.donorId, session);
      await AuditLog.create([{ receiptId: receipt._id, receiptNumber: receipt.receiptNumber, action: 'CANCEL', previous, updated: snap(receipt), performedBy: actor.id, performedByName: actor.name }] as any, { session });
      result = receipt;
    });
    return result;
  } finally { await session.endSession(); }
}

/** Build a Mongo filter from query params (shared by list + Excel export). */
export function buildReceiptFilter(q: Record<string, any>) {
  const f: any = {};
  const and: any[] = [];
  if (q.q) {
    const term = String(q.q).trim();
    const or: any[] = [
      { 'donor.name': new RegExp(esc(term), 'i') },
      { 'donor.mobileNumber': new RegExp(esc(term)) },
      { donationDescription: new RegExp(esc(term), 'i') },
    ];
    if (/^\d+$/.test(term)) or.push({ receiptNumber: Number(term) });
    and.push({ $or: or });
  }
  if (q.category) f.donationCategory = q.category;
  if (q.status) f.status = q.status;
  if (q.donorId && mongoose.isValidObjectId(q.donorId)) f.donorId = new mongoose.Types.ObjectId(q.donorId);
  if (q.dateFrom || q.dateTo) {
    f.receiptDate = {};
    if (q.dateFrom) f.receiptDate.$gte = new Date(q.dateFrom);
    if (q.dateTo) { const d = new Date(q.dateTo); d.setUTCHours(23, 59, 59, 999); f.receiptDate.$lte = d; }
  }
  if (q.minAmount || q.maxAmount) {
    f.amount = {};
    if (q.minAmount) f.amount.$gte = Number(q.minAmount);
    if (q.maxAmount) f.amount.$lte = Number(q.maxAmount);
  }
  if (and.length) f.$and = and;
  return f;
}
