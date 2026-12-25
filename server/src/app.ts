import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import path from 'path';
import fs from 'fs';
import { config } from './config';
import { errorHandler } from './middleware/error';
import auth from './routes/auth';
import receipts from './routes/receipts';
import donors from './routes/donors';
import { dashboardRouter, reportsRouter, usersRouter, settingsRouter, backupRouter } from './routes/admin';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false }));
  if (process.env.NODE_ENV !== 'production' && process.env.CLIENT_ORIGIN) {
    app.use(cors({ origin: process.env.CLIENT_ORIGIN.split(',').map((origin) => origin.trim()), exposedHeaders: ['Content-Disposition'] }));
  }
  app.use(express.json({ limit: '4mb' }));
  if (process.env.NODE_ENV !== 'test') app.use(morgan('tiny'));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', auth);
  app.use('/api/receipts', receipts);
  app.use('/api/donors', donors);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/backups', backupRouter);

  const dist = process.env.CLIENT_DIST
    ? path.resolve(process.env.CLIENT_DIST)
    : path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, {
      setHeaders: (res, filePath) => {
        if (filePath.startsWith(path.join(dist, 'assets') + path.sep)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (path.basename(filePath) === 'index.html') {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    }));
    app.get(/^\/assets\/.*/, (_req, res) => res.sendStatus(404));
    app.get(/^\/(?!api).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(dist, 'index.html'));
    });
  } else if (process.env.NODE_ENV === 'production') {
    console.warn(`Frontend build not found at ${dist}; run npm run build:client`);
  }
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  app.use(errorHandler);
  return app;
}
