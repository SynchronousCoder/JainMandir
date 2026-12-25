import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import mongoose from 'mongoose';
import { EJSON } from 'bson';
import { config } from '../config';

const COLLECTIONS = ['receipts', 'donors', 'counters', 'auditlogs', 'adminusers', 'settings'];
const dir = () => { const d = path.resolve(config.backupDir); fs.mkdirSync(d, { recursive: true }); return d; };
export const backupPath = (name: string) => (/^backup-[\w.-]+\.json\.gz$/.test(name) ? path.join(dir(), name) : null);

/** Portable logical backup (all collections, Extended JSON, gzip). Works on Atlas and local; no mongodump needed. */
export async function buildBackupBuffer() {
  const db = mongoose.connection.db!;
  const data: Record<string, unknown[]> = {};
  for (const c of COLLECTIONS) data[c] = await db.collection(c).find().toArray();
  const name = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json.gz`;
  const buffer = zlib.gzipSync(EJSON.stringify({ version: 1, createdAt: new Date(), data }, { relaxed: false }));
  return { name, buffer, counts: Object.fromEntries(COLLECTIONS.map((c) => [c, data[c].length])) as Record<string, number> };
}

/** Server-disk backup (self-hosted only; serverless hosts have no persistent disk). */
export async function createBackup() {
  const { name, buffer, counts } = await buildBackupBuffer();
  const file = path.join(dir(), name);
  fs.writeFileSync(file, buffer);
  // retention
  const cutoff = Date.now() - config.backupRetentionDays * 864e5;
  for (const f of fs.readdirSync(dir())) { const p = path.join(dir(), f); if (f.startsWith('backup-') && fs.statSync(p).mtimeMs < cutoff) fs.unlinkSync(p); }
  return { name, size: fs.statSync(file).size, counts };
}
export async function listBackups() {
  return fs.readdirSync(dir()).filter((f) => f.startsWith('backup-')).sort().reverse()
    .map((f) => { const s = fs.statSync(path.join(dir(), f)); return { name: f, size: s.size, createdAt: s.mtime }; });
}
export async function restoreBackup(file: string) {
  const parsed: any = EJSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'), { relaxed: false });
  const db = mongoose.connection.db!;
  for (const c of COLLECTIONS) {
    await db.collection(c).deleteMany({});
    const docs = parsed.data?.[c] ?? [];
    if (docs.length) await db.collection(c).insertMany(docs);
  }
  return Object.fromEntries(COLLECTIONS.map((c) => [c, parsed.data?.[c]?.length ?? 0]));
}
