import 'dotenv/config';
export const config = {
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/jain_samiti?replicaSet=rs0',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  smtp: { host: process.env.SMTP_HOST || '', port: Number(process.env.SMTP_PORT || 587), secure: process.env.SMTP_SECURE === 'true', user: process.env.SMTP_USER || '', pass: process.env.SMTP_PASS || '', from: process.env.SMTP_FROM || '' },
  backupDir: process.env.BACKUP_DIR || './backups',
  backupRetentionDays: Number(process.env.BACKUP_RETENTION_DAYS || 30),
};
export function assertConfig() {
  if (!config.jwtSecret || config.jwtSecret.length < 16) throw new Error('JWT_SECRET must be set (16+ chars)');
}
