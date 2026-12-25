import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { config } from '../config';
import { connectDb } from '../db';
import { AdminUser, Settings } from '../models';

export async function seedAdmin(username = process.env.SEED_ADMIN_USERNAME || 'admin', password = process.env.SEED_ADMIN_PASSWORD || '') {
  if (!password) throw new Error('Set SEED_ADMIN_PASSWORD');
  await Settings.updateOne({ _id: 'main' }, { $setOnInsert: {} }, { upsert: true });
  if (await AdminUser.exists({ username: username.toLowerCase() })) return false;
  await AdminUser.create({ name: 'Administrator', username, passwordHash: await bcrypt.hash(password, 12), role: 'ADMIN' });
  return true;
}
if (require.main === module) connectDb(config.mongoUri).then(() => seedAdmin()).then((c) => { console.log(c ? 'Admin created' : 'Admin already exists'); return mongoose.disconnect(); }).catch((e) => { console.error(e.message); process.exit(1); });
