import { Router } from 'express';
import mongoose from 'mongoose';
import { Donor, Receipt } from '../models';
import { authenticate } from '../middleware/auth';
import { wrap } from '../middleware/error';
import { HttpError } from '../utils/errors';

const r = Router();
r.use(authenticate);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

r.get('/suggest', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json([]);
  const rx = new RegExp(/^[0-9+\- ]+$/.test(q) ? esc(q) : '^' + esc(q), 'i');
  res.json(await Donor.find({ $or: [{ name: rx }, { mobileNumber: new RegExp(esc(q)) }] }).sort({ totalDonations: -1 }).limit(8).lean());
}));

r.get('/', wrap(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1), limit = Math.min(100, Number(req.query.limit) || 20);
  const q = String(req.query.q || '').trim();
  const filter: any = q ? { $or: [{ name: new RegExp(esc(q), 'i') }, { mobileNumber: new RegExp(esc(q)) }, { address: new RegExp(esc(q), 'i') }] } : {};
  const sortable = ['name', 'totalDonations', 'totalReceipts', 'lastDonationDate'];
  const sortBy = sortable.includes(String(req.query.sortBy)) ? String(req.query.sortBy) : 'name';
  const dir = req.query.sortDir === 'desc' ? -1 : 1;
  const [items, total] = await Promise.all([
    Donor.find(filter).sort({ [sortBy]: dir }).skip((page - 1) * limit).limit(limit).lean(), Donor.countDocuments(filter)]);
  res.json({ items, total, page, limit, pages: Math.ceil(total / limit) });
}));

r.get('/:id', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Donor not found');
  const donor = await Donor.findById(req.params.id).lean();
  if (!donor) throw new HttpError(404, 'Donor not found');
  const receipts = await Receipt.find({ donorId: donor._id }).sort({ receiptNumber: -1 }).lean();
  res.json({ donor, receipts });
}));
export default r;
