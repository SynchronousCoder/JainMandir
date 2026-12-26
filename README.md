# Jain Samiti – Digital Receipt & Donation Management System

English-only web app for **Shri 1008 Parshwanath Digambar Jain Samiti (Regd.)**: sequential donation receipts, A5/A4 PDFs, donors, dashboard, Excel reports, audit log, backups.

Stack: React + TypeScript + Tailwind + Recharts (`client/`), Node + Express + TypeScript + Mongoose (`server/`), PDFKit, ExcelJS, public access with no login.

## Quick start (development)

```bash
cd server && cp .env.example .env     # set MONGODB_URI
npm install && npm run dev     # API on :4000
cd ../client && npm install && npm run dev            # UI on :5173 (proxies /api)
```

No MongoDB handy? `cd server && npm run dev:memory` starts the API on an **in-memory replica set** (data is lost on exit; no login required) – for trying the app only.

## MongoDB

- Transactions need a **replica set**. MongoDB Atlas is one by default. Locally: `mongod --replSet rs0` then `rs.initiate()` in `mongosh`, and use `MONGODB_URI=mongodb://127.0.0.1:27017/jain_samiti?replicaSet=rs0`.
- Receipt numbers come from the `counters` collection via atomic `findOneAndUpdate/$inc` inside the same transaction that saves the receipt. The counter is initialised from the highest existing receipt (or _Starting receipt number_ − 1). Cancelling never decrements it; it can only be raised in Settings.
- Collections: `receipts` (unique index on `receiptNumber`), `donors`, `counters`, `auditlogs`, `settings`.

## Production deployment (single Node service)

The root scripts install both workspaces, build the client first, then build the Express server. The server serves `client/dist` and the API from the same port.

```bash
npm run install:all
npm run build
npm start
```

`npm run build` is install-free. `install:all` explicitly includes development dependencies because TypeScript, tsx, Vite, Tailwind, and their types are required during build. The host must run the install command before its build command. Set `NODE_ENV=production` in the host environment; `npm start` runs `node server/dist/index.js`.

The required environment variable is `MONGODB_URI` (a replica set; MongoDB Atlas works). Set `PORT` if the host does not inject it. Configure `SMTP_*` only when sending email. `CLIENT_ORIGIN` is optional and is used only for local development. `CLIENT_DIST` is optional; by default the server resolves `client/dist` relative to its compiled or TypeScript location.

### Render

- Service type: Web Service; root directory: repository root (`.`).
- Build command: `npm run install:all && npm run build`.
- Start command: `npm start`.
- Environment: `NODE_ENV=production`, `MONGODB_URI`, and `SMTP_*` if needed. Render supplies `PORT`.
- Health check path: `/api/health`.

### Railway

- Service root directory: repository root (`.`).
- Build command: `npm run install:all && npm run build`.
- Start command: `npm start`.
- Variables: `NODE_ENV=production`, `MONGODB_URI`, and `SMTP_*` if needed. Railway supplies `PORT`.
- Health check path: `/api/health`.



Hosts without a persistent disk lose files in `server/backups` when instances are replaced. Enable Atlas backups and use the in-app backup download to keep a copy elsewhere. `vercel.json` and `api/index.ts` remain available only for the optional Vercel alternative below; they are not needed in single-server mode. Build `dist` folders on the server; do not commit them.
## Deploying to Vercel

Already set up: `vercel.json` (build, `/api/*` → serverless function, SPA fallback) and `api/index.ts` (wraps the Express app, caches the DB connection).

1. Create a MongoDB Atlas cluster; allow Vercel in _Network Access_; copy the connection string.
2. Import the repo in Vercel with the **repo root** as the project root (Framework preset: Other).
3. Set environment variables: `MONGODB_URI`, `CLIENT_ORIGIN` (your Vercel URL), and `SMTP_*` if emailing.

5. Deploy, then check `/api/health`, open the home page and one receipt PDF.
   Notes: Vercel has no persistent disk, so use **Download backup now** (Admin Settings) and enable Atlas Cloud Backup; request bodies are capped at ~4.5 MB.

## Backups

- In-app: Admin Settings → _Create backup now_ (download from the same page), or `npm run backup` (cron it, e.g. `0 2 * * * cd /app/server && npm run backup`). Files go to `BACKUP_DIR`, pruned after `BACKUP_RETENTION_DAYS`.
- Restore (replaces all data): `npm run restore -- backups/backup-<timestamp>.json.gz`.
- On Atlas, also enable Atlas Cloud Backup. Copy backup files off the server; they contain application data.

## Access

The website and API are public. Anyone who can reach the deployment can view and change receipts, settings, reports, and backups.

## Behaviour notes

- Email: donors have an optional email address. Receipts are emailed as a PDF attachment through the SMTP account configured by `SMTP_*` in `server/.env` (any provider: Gmail app password, Office 365, SES, etc.). Without SMTP settings the Email button reports that email is not configured. Receipts are never emailed automatically unless "Email the receipt after saving" is ticked.
- Duplicate = same receipt number with a DUPLICATE watermark; the stored receipt is never modified. Cancelled receipts print with a CANCELLED watermark.
- Double-clicks / retries are de-duplicated with an `Idempotency-Key` per form submission.
- Amounts are whole rupees. Amount in words uses the Indian system (lakh/crore) and can be edited.
- Dates are stored as calendar dates (no time zone shifts); "today" uses India time.
- The PDF layout was built from the written specification (no reference photo was available). Tune positions in `server/src/services/pdfService.ts`.

## Tests

`cd server && npm test` – end-to-end run on an in-memory replica set: 40 concurrent receipts get unique sequential numbers, idempotency, cancellation rules, audit log, PDF, Excel, backup/restore.

