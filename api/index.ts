// Vercel serverless entry: wraps the Express app. The DB connection is cached across warm invocations.
import { assertConfig } from '../server/src/config';
import { connectDb } from '../server/src/db';
import { createApp } from '../server/src/app';

const app = createApp();
let ready: Promise<void> | null = null;

export default async function handler(req: any, res: any) {
  try {
    assertConfig();
    ready ??= connectDb().catch((e) => { ready = null; throw e; });
    await ready;
  } catch (e: any) {
    console.error('Startup failed:', e.message);
    res.statusCode = 500; res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'Server is not configured correctly' }));
  }
  return app(req, res);
}
