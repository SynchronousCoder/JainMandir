// Dev helper: runs the API against an in-memory MongoDB replica set (data is NOT persisted). Real use: set MONGODB_URI.
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { config, assertConfig } from '../config';
import { connectDb } from '../db';
import { createApp } from '../app';
import { seedAdmin } from './seedAdmin';
(async () => {
  assertConfig();
  const rs = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await connectDb(rs.getUri('jain_samiti'));
  await seedAdmin('admin', process.env.SEED_ADMIN_PASSWORD || 'ChangeMe@123');
  createApp().listen(config.port, () => console.log(`DEV (in-memory DB) API on :${config.port} — login admin / ${process.env.SEED_ADMIN_PASSWORD || 'ChangeMe@123'}`));
})();
