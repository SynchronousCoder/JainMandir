import mongoose from 'mongoose';
import { config } from '../config';
import { restoreBackup } from '../services/backupService';
const file = process.argv[2];
if (!file) { console.error('Usage: npm run restore -- <backup-file.json.gz>  (REPLACES all data)'); process.exit(1); }
mongoose.connect(config.mongoUri).then(() => restoreBackup(file)).then((r) => { console.log('Restored:', r); return mongoose.disconnect(); }).catch((e) => { console.error(e); process.exit(1); });
