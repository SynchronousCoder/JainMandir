import { config, assertConfig } from './config';
import { connectDb } from './db';
import { createApp } from './app';

(async () => {
  assertConfig();
  await connectDb();
  createApp().listen(config.port, () => console.log(`API listening on :${config.port}`));
})().catch((e) => { console.error(e); process.exit(1); });
