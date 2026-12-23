import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { cacheDir, config, isProd } from './config.js';

let embedded;

export async function connectDb() {
  let uri = config.mongoUri;
  if (!uri) {
    if (isProd) throw new Error('MONGODB_URI must be set in production');
    // No database configured: download and run a local MongoDB so `npm run dev` just works.
    const { MongoMemoryServer } = await import('mongodb-memory-server-core');
    const dbPath = path.join(cacheDir, 'mongo');
    fs.mkdirSync(dbPath, { recursive: true });
    embedded = await MongoMemoryServer.create({
      binary: { version: '7.0.14', downloadDir: path.join(cacheDir, 'mongodb-binaries') },
      instance: { dbPath, storageEngine: 'wiredTiger', dbName: 'social_dashboard' },
    });
    uri = embedded.getUri('social_dashboard');
    console.log('MONGODB_URI not set: using local MongoDB in server/.cache/mongo');
  }
  await mongoose.connect(uri);
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}

export async function closeDb() {
  await mongoose.disconnect();
  await embedded?.stop({ doCleanup: false });
}
