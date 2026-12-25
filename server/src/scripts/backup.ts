import mongoose from 'mongoose';
import { connectDb } from '../db';
import { createBackup } from '../services/backupService';
connectDb().then(createBackup).then((r) => { console.log('Backup written:', r); return mongoose.disconnect(); }).catch((e) => { console.error(e); process.exit(1); });
