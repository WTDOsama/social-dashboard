import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { config, isProd, root } from './config.js';
import { errorHandler } from './middleware/errors.js';
import api from './routes/index.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: { directives: {
      imgSrc: ["'self'", 'data:', 'https:'],
      frameAncestors: isProd ? ["'self'"] : ['*'],
      upgradeInsecureRequests: isProd ? [] : null,
    } },
    frameguard: isProd,
  }));
  if (config.clientOrigins.length) app.use(cors({ origin: config.clientOrigins, exposedHeaders: ['Content-Disposition'] }));
  app.use('/api', express.json({ limit: '50kb' }), api);

  // When the client has been built, serve it too. That makes a one-service deploy possible.
  const dist = path.join(root, '../client/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
  app.use(errorHandler);
  return app;
}
