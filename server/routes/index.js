import { Router } from 'express';
import * as accounts from '../controllers/accounts.js';
import * as auth from '../controllers/auth.js';
import * as misc from '../controllers/misc.js';
import * as posts from '../controllers/posts.js';
import * as reports from '../controllers/reports.js';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { notFound } from '../middleware/errors.js';
import { apiLimit, authLimit, syncLimit } from '../middleware/limits.js';
import { DEMO_EMAIL, DEMO_PASSWORD } from '../services/seed.js';

const api = Router();
api.use(apiLimit);
api.get('/health', (_req, res) => res.json({ ok: true }));
api.get('/config', (_req, res) => res.json({ demo: config.demo ? { email: DEMO_EMAIL, password: DEMO_PASSWORD } : null }));

api.post('/auth/register', authLimit, auth.register);
api.post('/auth/login', authLimit, auth.login);

api.use(requireAuth); // everything below needs a valid token
// Tokens live in the browser, so logging out means the client drops its token.
api.get('/auth/me', auth.me);
api.put('/auth/me', auth.updateMe);
api.put('/auth/password', authLimit, auth.changePassword);

api.get('/accounts', accounts.list);
api.post('/accounts', syncLimit, accounts.connect);
api.post('/accounts/:id/sync', syncLimit, accounts.sync);
api.delete('/accounts/:id', accounts.disconnect);

api.get('/analytics/overview', misc.getOverview);
api.get('/posts', posts.list);
api.get('/posts/export', posts.exportCsv);

api.get('/reports', reports.list);
api.post('/reports', reports.create);
api.get('/reports/:id/:format', reports.download);
api.delete('/reports/:id', reports.remove);

api.get('/notifications', misc.listNotifications);
api.post('/notifications/read', misc.readNotifications);
api.get('/goals', misc.listGoals);
api.post('/goals', misc.createGoal);
api.delete('/goals/:id', misc.deleteGoal);
api.get('/stream', misc.stream);
api.use(notFound);

export default api;
