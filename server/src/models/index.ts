import mongoose, { Schema, InferSchemaType } from 'mongoose';

export const CATEGORIES = ['Temple Construction', 'Monthly Donation', 'Puja Material', 'Other'] as const;

const receiptSchema = new Schema({
  receiptNumber: { type: Number, required: true, unique: true, index: true },
  receiptDate: { type: Date, required: true, index: true },
  donorId: { type: Schema.Types.ObjectId, ref: 'Donor', index: true },
  donor: {
    name: { type: String, required: true, trim: true, index: true },
    fatherOrHusbandName: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    mobileNumber: { type: String, trim: true, default: '', index: true },
    email: { type: String, trim: true, lowercase: true, default: '' },
  },
  donationCategory: { type: String, enum: CATEGORIES, required: true, index: true },
  donationDescription: { type: String, trim: true, default: '' },
  amount: { type: Number, required: true, min: 1, validate: { validator: Number.isInteger, message: 'Amount must be a whole number of rupees' } },
  amountInWords: { type: String, required: true, trim: true },
  receivedBy: { type: String, trim: true, default: '' },
  status: { type: String, enum: ['ACTIVE', 'CANCELLED'], default: 'ACTIVE', index: true },
  cancelReason: { type: String, default: '' },
  cancelledAt: Date,
  idempotencyKey: { type: String, index: { unique: true, sparse: true } },
  createdBy: { type: Schema.Types.ObjectId, ref: 'AdminUser' },
}, { timestamps: true });
receiptSchema.index({ 'donor.name': 'text', donationDescription: 'text' });
export const Receipt = mongoose.model('Receipt', receiptSchema);

const donorSchema = new Schema({
  name: { type: String, required: true, trim: true, index: true },
  fatherOrHusbandName: { type: String, trim: true, default: '' },
  address: { type: String, trim: true, default: '' },
  mobileNumber: { type: String, trim: true, default: '', index: true },
  email: { type: String, trim: true, lowercase: true, default: '' },
  totalDonations: { type: Number, default: 0 },
  totalReceipts: { type: Number, default: 0 },
  lastDonationDate: Date,
}, { timestamps: true });
export const Donor = mongoose.model('Donor', donorSchema);

const counterSchema = new Schema({ _id: String, sequenceValue: { type: Number, default: 0 } });
export const Counter = mongoose.model('Counter', counterSchema);

const auditSchema = new Schema({
  receiptId: { type: Schema.Types.ObjectId, ref: 'Receipt', index: true },
  receiptNumber: { type: Number, index: true },
  action: { type: String, enum: ['CREATE', 'UPDATE', 'CANCEL'], required: true },
  previous: Schema.Types.Mixed,
  updated: Schema.Types.Mixed,
  performedBy: { type: Schema.Types.ObjectId, ref: 'AdminUser' },
  performedByName: String,
}, { timestamps: { createdAt: 'timestamp', updatedAt: false } });
export const AuditLog = mongoose.model('AuditLog', auditSchema);

const userSchema = new Schema({
  name: { type: String, required: true, trim: true },
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['ADMIN', 'OPERATOR'], default: 'OPERATOR' },
  active: { type: Boolean, default: true },
  lastLogin: Date,
}, { timestamps: true });
export const AdminUser = mongoose.model('AdminUser', userSchema);

// Single-document settings
const settingsSchema = new Schema({
  _id: { type: String, default: 'main' },
  organizationName: { type: String, default: 'Shri 1008 Parshwanath Digambar Jain Samiti (Regd.)' },
  headerText: { type: String, default: 'Om Shri Parshwanathaya Namah Om' },
  registrationNumber: { type: String, default: 'S/61279/2008' },
  address: { type: String, default: 'B-4, Shubhash Chowk - Mangal Bazar, Laxmi Nagar, Delhi-92' },
  logo: { type: String, default: '' },       // data URL (png/jpg)
  signature: { type: String, default: '' },  // data URL (png/jpg)
  startingReceiptNumber: { type: Number, default: 1 },
  defaultCategory: { type: String, enum: CATEGORIES, default: 'Monthly Donation' },
  defaultReceiptDate: { type: String, enum: ['TODAY', 'BLANK'], default: 'TODAY' },
}, { timestamps: true });
export const Settings = mongoose.model('Settings', settingsSchema);

export type ReceiptDoc = InferSchemaType<typeof receiptSchema> & { _id: mongoose.Types.ObjectId };
