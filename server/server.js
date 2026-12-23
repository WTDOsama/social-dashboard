import { createApp } from './app.js';
import { config } from './config.js';
import { enableYouTube } from './services/providers/index.js';
import { closeDb, connectDb } from './db.js';
import { seedDemo } from './services/seed.js';
import { tick } from './services/simulator.js';
import { syncAll } from './services/sync.js';

enableYouTube(process.env.YOUTUBE_API_KEY);
await connectDb();
if (config.demo) await seedDemo();
const server = createApp().listen(config.port, '0.0.0.0', () => console.log(`Listening on http://localhost:${config.port}`));

const every = (ms, job) => setInterval(() => job().catch((e) => console.error(e)), ms);
syncAll().catch(console.error);
every(30 * 60 * 1000, syncAll);
if (config.demo) every(12000, tick);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    server.closeAllConnections();
    server.close();
    await closeDb();
    process.exit(0);
  });
}
