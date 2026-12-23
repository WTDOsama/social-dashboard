import { storage } from '../storage.js';
import { toCsv } from './csv.js';
import { addDays, today } from './dates.js';
import { filterPosts, overview } from './overview.js';
import { enableYouTube, livePlatforms, providerFor, providers } from './providers/index.js';

// Answers the same requests as the server, entirely in this browser.
// Used when the site is hosted without a server, so visitors can still try it.
enableYouTube(import.meta.env?.VITE_YOUTUBE_API_KEY);

const KEY = 'demo-state';
const LENGTH = { daily: 1, weekly: 7, monthly: 30, yearly: 365 };
const id = () => Math.random().toString(36).slice(2);
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const engagement = (p) => (p.followersAtPost ? ((p.likes + p.comments + p.shares) / p.followersAtPost) * 100 : 0);

let db;
const save = () => storage.set(KEY, JSON.stringify({ user: db.user, accounts: db.accounts, goals: db.goals, reports: db.reports, notifications: db.notifications }));
const followers = () => db.accounts.reduce((n, a) => n + a.followers, 0);

async function pull(account) {
  const data = await providerFor(account).fetch({ platform: account.platform, username: account.username, today: today() });
  const username = data.username || account.username;
  if (db.accounts.some((a) => a._id !== account._id && a.platform === account.platform && a.username === username)) fail(409, 'This channel is already connected.');
  account.username = username;
  db.posts = db.posts.filter((p) => p.account._id !== account._id).concat(data.posts.map((p) => ({
    ...p, _id: `${account._id}:${p.externalId}`, platform: account.platform, engagementRate: engagement(p),
    account: { _id: account._id, username: account.username, source: account.source },
  })));
  db.snapshots.set(account._id, data.snapshots);
  Object.assign(account, { displayName: data.displayName, followers: data.followers, following: data.following, status: 'ok', lastError: undefined, lastSyncedAt: new Date().toISOString() });
}

let opening;
export const open = () => (opening ??= load());
async function load() {
  let saved = null;
  try { saved = JSON.parse(storage.get(KEY)); } catch { /* start again */ }
  db = {
    user: { id: 'demo', name: 'Demo Studio', email: 'demo@example.com', widgets: [], demo: true, browserOnly: true },
    accounts: ['instagram', 'tiktok', 'youtube', 'x'].map((platform) => ({ _id: platform, platform, username: 'claystudio', source: 'sample' })),
    goals: null, reports: [], notifications: [], ...saved, posts: [], snapshots: new Map(),
  };
  await Promise.all(db.accounts.map((a) => pull(a).catch((e) => Object.assign(a, { status: 'error', lastError: e.message }))));
  db.goals ??= [{ _id: id(), metric: 'followers', startValue: followers() - 700, target: Math.ceil((followers() + 500) / 1000) * 1000, startDate: addDays(today(), -28), deadline: addDays(today(), 40) }];
  save();
}

function notify(type, key, link, message, count = 0) {
  const old = db.notifications.find((n) => n.key === key);
  const total = (old?.count || 0) + count;
  const note = { _id: key, key, type, link, count: total, read: false, updatedAt: new Date().toISOString(), message: typeof message === 'function' ? message(total) : message };
  db.notifications = [note, ...db.notifications.filter((n) => n !== old)].slice(0, 40);
}
const plural = (n, word) => `${n.toLocaleString('en')} new ${word}${n === 1 ? '' : 's'}`;

/** Small random changes to the sample accounts, like the server's demo mode. */
export async function tick() {
  await open();
  const samples = db.accounts.filter((a) => a.source === 'sample');
  const account = samples[Math.floor(Math.random() * samples.length)];
  if (!account) return;
  const post = db.posts.filter((p) => p.account._id === account._id).sort((a, b) => b.publishedAt - a.publishedAt)[Math.floor(Math.random() * 3)];
  if (post) {
    post.likes += 1 + Math.floor(Math.random() * 6);
    if (Math.random() < 0.4) {
      post.comments += 1;
      notify('comments', `comments:${account._id}:${today()}`, '/posts', (n) => `${plural(n, 'comment')} today on @${account.username}`, 1);
    }
    post.engagementRate = engagement(post);
  }
  const last = db.snapshots.get(account._id)?.at(-1);
  if (last && Math.random() < 0.5) {
    last.followers += 1;
    account.followers = last.followers;
    notify('followers', `followers:${account._id}:${today()}`, '/', (n) => `${plural(n, 'follower')} today on @${account.username}`, 1);
  }
  save();
}

const listPosts = (f) => {
  const [key, dir] = [f.sort || 'publishedAt', f.dir === 'asc' ? 1 : -1];
  return filterPosts(db.posts, f).sort((a, b) => (a[key] - b[key]) * dir || (a._id < b._id ? -1 : 1));
};

export async function handle(path, { method = 'GET', body = {} } = {}) {
  await open();
  const [route, search] = path.split('?');
  const f = Object.fromEntries(new URLSearchParams(search));
  const [, name, key, action] = route.split('/');
  const result = await answer(`${method} /${name}`, { f, key, action, body });
  if (method !== 'GET') save();
  return result && structuredClone(result);
}

async function answer(call, { f, key, action, body }) {
  switch (call) {
    case 'GET /auth': return { user: db.user };
    case 'PUT /auth':
      if (key === 'password') fail(403, 'The demo password can’t be changed.');
      if (body.name) db.user.name = body.name;
      if (body.widgets) db.user.widgets = body.widgets;
      return { user: db.user };
    case 'GET /accounts': return { accounts: db.accounts, live: livePlatforms() };
    case 'POST /accounts': {
      if (action === 'sync') { const a = db.accounts.find((x) => x._id === key); if (a.source === 'live' || !db.snapshots.has(key)) await pull(a); a.lastSyncedAt = new Date().toISOString(); return { account: a }; }
      const provider = providers[body.platform];
      const username = provider.normalize(body.username);
      if (db.accounts.some((a) => a.platform === body.platform && a.username === username)) fail(409, `@${username} is already connected.`);
      const account = { _id: id(), platform: body.platform, username, source: provider.source };
      await pull(account);
      db.accounts.push(account);
      return { account };
    }
    case 'DELETE /accounts':
      db.accounts = db.accounts.filter((a) => a._id !== key);
      db.posts = db.posts.filter((p) => p.account._id !== key);
      db.snapshots.delete(key);
      return null;
    case 'GET /analytics': { const to = f.to || today(); return overview(db, { ...f, to, from: f.from || addDays(to, -29) }); }
    case 'GET /posts': {
      const [all, limit, page] = [listPosts(f), Number(f.limit) || 12, Number(f.page) || 1];
      return { posts: all.slice((page - 1) * limit, page * limit), total: all.length, page, pages: Math.max(1, Math.ceil(all.length / limit)) };
    }
    case 'GET /reports': return { reports: db.reports };
    case 'POST /reports': {
      const to = addDays(today(), -1);
      const from = addDays(to, 1 - LENGTH[body.period]);
      const report = { _id: id(), period: body.period, platform: body.platform, from, to, data: overview(db, { from, to, platform: body.platform }) };
      db.reports = [report, ...db.reports].slice(0, 20);
      notify('report', `report:${report._id}`, '/reports', `${body.period[0].toUpperCase()}${body.period.slice(1)} report is ready`);
      return { report };
    }
    case 'DELETE /reports': db.reports = db.reports.filter((r) => r._id !== key); return null;
    case 'GET /notifications': return { notifications: db.notifications, unread: db.notifications.filter((n) => !n.read).length };
    case 'POST /notifications': db.notifications.forEach((n) => { n.read = true; }); return null;
    case 'GET /goals': return { goals: db.goals.map((g) => {
      const current = g.metric === 'followers' ? followers() : overview(db, { from: g.startDate, to: today() }).totals[g.metric];
      return { ...g, current, progress: Math.min(1, Math.max(0, (current - g.startValue) / (g.target - g.startValue))) };
    }).sort((a, b) => (a.deadline < b.deadline ? -1 : 1)) };
    case 'POST /goals': {
      const startValue = body.metric === 'followers' ? followers() : 0;
      const target = Number(body.target);
      if (target <= startValue) fail(400, `You already have ${startValue.toLocaleString('en')} followers. Set a higher target.`);
      db.goals.push({ _id: id(), metric: body.metric, target, deadline: body.deadline, startValue, startDate: today() });
      return null;
    }
    case 'DELETE /goals': db.goals = db.goals.filter((g) => g._id !== key); return null;
    default: return fail(404, 'Not found.');
  }
}

/** CSV files, built here instead of on the server. */
export async function file(path) {
  await open();
  const [route, search] = path.split('?');
  if (route === '/posts/export') {
    const posts = listPosts(Object.fromEntries(new URLSearchParams(search)));
    return { name: 'posts.csv', text: toCsv(['published_at', 'platform', 'account', 'type', 'caption', 'likes', 'comments', 'shares', 'views', 'reach', 'impressions', 'engagement_rate_percent', 'url'],
      posts.map((p) => [p.publishedAt.toISOString(), p.platform, p.account.username, p.type, p.caption, p.likes, p.comments, p.shares, p.views, p.reach, p.impressions, Number(p.engagementRate.toFixed(3)), p.permalink])) };
  }
  const report = db.reports.find((r) => r._id === route.split('/')[2]) || fail(404, 'That report no longer exists.');
  const { series, totals, followers: people, range } = report.data;
  const cols = ['posts', 'likes', 'comments', 'shares', 'reach', 'impressions'];
  const row = (label, r, n) => [label, ...cols.map((c) => r[c]), r.engagement === null ? null : Number(r.engagement.toFixed(3)), n];
  const total = (p) => (Object.keys(p).length ? Object.values(p).reduce((n, x) => n + x.total, 0) : null);
  return { name: `${report.period}-report-${report.to}.csv`, text: toCsv([`${range.bucket}_starting`, ...cols, 'engagement_rate_percent', 'followers'],
    [...series.map((r, i) => row(r.date, r, total(people[i].platforms))), row('total', totals, totals.followers)]) };
}
