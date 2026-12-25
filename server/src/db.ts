import mongoose from 'mongoose';
import { config } from './config';
import { Receipt, Donor, AuditLog, AdminUser, Settings } from './models';
import { ensureCounter } from './services/receiptService';

export async function connectDb(uri = config.mongoUri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000, maxPoolSize: 5 });
  await Promise.all([Receipt, Donor, AuditLog, AdminUser, Settings].map((m) => m.init()));
  const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
  if (!hello.setName) console.warn('WARNING: MongoDB is not a replica set; transactions will fail. See README.');
  await ensureCounter();
}
