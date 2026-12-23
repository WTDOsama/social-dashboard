process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import mongoose from 'mongoose';
import request from 'supertest';

const { createApp } = await import('../app.js');
const { cacheDir } = await import('../config.js');
const { Account, Notification, Post, Snapshot } = await import('../models/index.js');
const { getJson } = await import('../services/http.js');
const { toCsv } = await import('../services/csv.js');
const { mapPost } = await import('../services/providers/bluesky.js');
const { syncAccount } = await import('../services/sync.js');
const { providers } = await import('../services/providers/index.js');
const { addDays, today } = await import('../services/dates.js');
const { tick } = await import('../services/simulator.js');

let mongo; let app; let ana; let ben;
const as = (token) => ({
  get: (u) => request(app).get(u).auth(token, { type: 'bearer' }),
  post: (u, b) => request(app).post(u).auth(token, { type: 'bearer' }).send(b),
  put: (u, b) => request(app).put(u).auth(token, { type: 'bearer' }).send(b),
  del: (u) => request(app).delete(u).auth(token, { type: 'bearer' }),
});
const signUp = async (name) => (await request(app).post('/api/auth/register').send({ name, email: `${name}@test.dev`, password: 'long-enough' })).body.token;

before(async () => {
  mongo = await MongoMemoryServer.create({ binary: { version: '7.0.14', downloadDir: path.join(cacheDir, 'mongodb-binaries') } });
  await mongoose.connect(mongo.getUri('test'));
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  app = createApp();
  ana = as(await signUp('ana'));
  ben = as(await signUp('ben'));
  assert.equal((await ana.post('/api/accounts', { platform: 'instagram', username: '@Creator' })).status, 201);
  assert.equal((await ana.post('/api/accounts', { platform: 'x', username: 'creator' })).status, 201);
});
after(async () => { await mongoose.disconnect(); await mongo.stop(); });

test('the in-browser demo matches the server', async () => {
  const fs = await import('node:fs');
  const demo = '../client/services/demo';
  for (const f of ['dates.js', 'http.js', 'csv.js', 'providers/bluesky.js', 'providers/index.js', 'providers/sample.js', 'providers/youtube.js']) {
    assert.equal(fs.readFileSync(`${demo}/${f}`, 'utf8'), fs.readFileSync(`services/${f}`, 'utf8'), `${f} differs from the server copy`);
  }
  const { handle } = await import('../../client/services/demo/index.js');
  const dan = as(await signUp('dan'));
  for (const platform of ['instagram', 'tiktok', 'youtube', 'x']) await dan.post('/api/accounts', { platform, username: 'claystudio' });
  const tidy = (o) => { o.slots.sort((a, b) => a.day - b.day || a.hour - b.hour); return JSON.parse(JSON.stringify(o)); };
  for (const q of ['', '&platform=tiktok', '&type=video&level=high', '&level=medium']) {
    for (const days of [6, 29, 89, 364]) {
      const url = `/analytics/overview?from=${addDays(today(), -days)}&to=${today()}${q}`;
      assert.deepEqual(tidy(await handle(url)), tidy((await dan.get(`/api${url}`)).body), url);
    }
  }
  const page = '/posts?sort=likes&page=2&q=kiln';
  assert.deepEqual((await handle(page)).posts.map((p) => p.likes), (await dan.get(`/api${page}`)).body.posts.map((p) => p.likes));
  for (const a of (await dan.get('/api/accounts')).body.accounts) await dan.del(`/api/accounts/${a._id}`);
});

test('auth: rejects bad input, duplicates, wrong passwords and object injection', async () => {
  const post = (u, b) => request(app).post(`/api/auth/${u}`).send(b);
  assert.equal((await post('register', { name: 'x', email: 'nope', password: 'long-enough' })).status, 400);
  assert.equal((await post('register', { name: 'x', email: 'x@test.dev', password: 'short' })).status, 400);
  assert.equal((await post('register', { name: 'x', email: 'ANA@test.dev', password: 'long-enough' })).status, 409);
  assert.equal((await post('login', { email: 'ana@test.dev', password: 'wrong' })).status, 401);
  assert.equal((await post('login', { email: { $ne: null }, password: { $ne: null } })).status, 400);
  assert.equal((await post('login', { email: 'ana@test.dev', password: 'long-enough' })).status, 200);
  assert.equal((await request(app).get('/api/posts')).status, 401);
  const me = await ana.get('/api/auth/me');
  assert.equal(JSON.stringify(me.body).includes('passwordHash'), false);
});

test('auth: changing the password ends older sessions', async () => {
  const old = as(await signUp('cat'));
  const res = await old.put('/api/auth/password', { current: 'long-enough', password: 'even-longer-one' });
  assert.equal(res.status, 200);
  assert.equal((await old.get('/api/auth/me')).status, 401);
  assert.equal((await as(res.body.token).get('/api/auth/me')).status, 200);
});

test('users cannot see or change each other’s data', async () => {
  const { accounts } = (await ana.get('/api/accounts')).body;
  assert.equal(accounts.length, 2);
  assert.equal((await ben.get('/api/accounts')).body.accounts.length, 0);
  assert.equal((await ben.get('/api/posts')).body.total, 0);
  assert.equal((await ben.del(`/api/accounts/${accounts[0]._id}`)).status, 404);
  assert.equal((await ben.post(`/api/accounts/${accounts[0]._id}/sync`)).status, 404);
  const { report } = (await ana.post('/api/reports', { period: 'weekly' })).body;
  assert.equal((await ben.get(`/api/reports/${report._id}/pdf`)).status, 404);
});

test('overview totals match the stored posts and snapshots', async () => {
  const from = addDays(today(), -89);
  for (const [query, match] of [
    ['', {}], ['&platform=x', { platform: 'x' }], ['&type=video', { type: 'video' }], ['&level=high', { engagementRate: { $gte: 6 } }],
  ]) {
    const { body } = await ana.get(`/api/analytics/overview?from=${from}&to=${today()}${query}`);
    const posts = await Post.find({ ...match, publishedAt: { $gte: new Date(from) } }).lean();
    const sum = (k) => posts.reduce((n, p) => n + p[k], 0);
    assert.ok(posts.length > 0);
    assert.equal(body.totals.posts, posts.length);
    assert.equal(body.totals.likes, sum('likes'));
    assert.equal(body.series.reduce((n, r) => n + r.likes, 0), sum('likes'));
    assert.equal(body.platforms.reduce((n, r) => n + r.likes, 0), sum('likes'));
    assert.ok(Math.abs(body.totals.engagement - ((sum('likes') + sum('comments') + sum('shares')) / sum('followersAtPost')) * 100) < 1e-9);
  }
  const { body } = await ana.get(`/api/analytics/overview?from=${from}&to=${today()}`);
  const at = async (date) => (await Snapshot.find({ date }).lean()).reduce((n, s) => n + s.followers, 0);
  assert.equal(body.totals.followers, await at(today()));
  assert.equal(body.totals.growth, (await at(today())) - (await at(addDays(from, -1))));
});

test('overview: bad ranges are refused, empty accounts are fine, long ranges are bucketed', async () => {
  assert.equal((await ana.get('/api/analytics/overview?from=2026-02-30')).status, 400);
  assert.equal((await ana.get('/api/analytics/overview?from=2026-02-02&to=2026-01-01')).status, 400);
  const empty = await ben.get('/api/analytics/overview');
  assert.equal(empty.status, 200);
  assert.equal(empty.body.totals.engagement, null);
  const year = await ana.get(`/api/analytics/overview?from=${addDays(today(), -364)}`);
  assert.ok(year.body.series.length <= 13);
});

test('posts: pages do not overlap, sorting and search work', async () => {
  const one = (await ana.get('/api/posts?limit=10&sort=likes')).body;
  const two = (await ana.get('/api/posts?limit=10&sort=likes&page=2')).body;
  assert.equal(new Set([...one.posts, ...two.posts].map((p) => p._id)).size, 20);
  assert.ok(one.posts.at(-1).likes >= two.posts[0].likes);
  const found = (await ana.get('/api/posts?q=KILN')).body;
  assert.ok(found.total > 0 && found.posts.every((p) => /kiln/i.test(p.caption)));
  assert.equal((await ana.get('/api/posts?q=.*(')).status, 200);
});

test('reports download as PDF and CSV and raise a notification', async () => {
  for (const period of ['daily', 'weekly', 'monthly', 'yearly']) {
    const { report } = (await ana.post('/api/reports', { period })).body;
    const pdf = await ana.get(`/api/reports/${report._id}/pdf`).buffer().parse((r, cb) => { const c = []; r.on('data', (d) => c.push(d)); r.on('end', () => cb(null, Buffer.concat(c))); });
    assert.equal(pdf.body.subarray(0, 5).toString(), '%PDF-');
    const csv = await ana.get(`/api/reports/${report._id}/csv`);
    assert.match(csv.text, new RegExp(`total,${report.data.totals.posts},${report.data.totals.likes},`));
  }
  assert.ok((await ana.get('/api/notifications')).body.notifications.some((n) => n.type === 'report'));
});

test('sync: a repeat run changes nothing, a gap is filled, an outage is reported once', async () => {
  const account = await Account.findOne({ platform: 'instagram' });
  const count = () => Promise.all([Post.countDocuments({ account: account._id }), Snapshot.countDocuments({ account: account._id })]);
  const before = await count();
  await syncAccount(account);
  assert.deepEqual(await count(), before);

  const cutoff = addDays(today(), -10);
  await Snapshot.deleteMany({ account: account._id, date: { $gt: cutoff } });
  await Post.deleteMany({ account: account._id, publishedAt: { $gt: new Date(`${cutoff}T23:59:59Z`) } });
  account.lastSyncedAt = new Date(`${cutoff}T23:59:59Z`);
  await syncAccount(account);
  assert.deepEqual(await count(), before);

  const real = providers.instagram;
  providers.instagram = { ...real, fetch: async () => { throw new Error('down'); } };
  await assert.rejects(syncAccount(account));
  await assert.rejects(syncAccount(await Account.findById(account._id)));
  providers.instagram = real;
  assert.equal((await Account.findById(account._id)).status, 'error');
  assert.equal(await Notification.countDocuments({ type: 'account' }), 1);
  await syncAccount(await Account.findById(account._id));
  assert.equal((await Account.findById(account._id)).status, 'ok');
});

test('live nudges keep snapshots and account totals in step', async () => {
  const { user } = await Account.findOne();
  for (let i = 0; i < 10; i++) await tick([String(user)]);
  for (const a of await Account.find()) assert.equal((await Snapshot.findOne({ account: a._id, date: today() })).followers, a.followers);
});

test('goals and widget layout are saved', async () => {
  assert.equal((await ana.post('/api/goals', { metric: 'followers', target: 5, deadline: addDays(today(), 5) })).status, 400);
  assert.equal((await ana.post('/api/goals', { metric: 'posts', target: 5, deadline: addDays(today(), 5) })).status, 201);
  assert.equal((await ana.get('/api/goals')).body.goals.length, 1);
  await ana.put('/api/auth/me', { widgets: [{ id: 'goals', visible: false }] });
  assert.deepEqual((await ana.get('/api/auth/me')).body.user.widgets, [{ id: 'goals', visible: false }]);
});

test('provider client waits on 429, gives up politely, and does not retry 404', async () => {
  let calls = 0;
  const reply = (status, body = {}, headers = {}) => new Response(JSON.stringify(body), { status, headers });
  const flaky = async () => (++calls < 3 ? reply(429, {}, { 'retry-after': '0.01' }) : reply(200, { ok: 1 }));
  assert.deepEqual(await getJson('x', { fetchImpl: flaky }), { ok: 1 });
  assert.equal(calls, 3);
  await assert.rejects(getJson('x', { fetchImpl: async () => reply(429, {}, { 'retry-after': '600' }) }), /limiting/);
  calls = 0;
  await assert.rejects(getJson('x', { fetchImpl: async () => { calls++; return reply(404); } }), { status: 404 });
  assert.equal(calls, 1);
});

test('Bluesky posts are mapped, CSV cells are made safe', () => {
  const p = mapPost({
    uri: 'at://did/app.bsky.feed.post/abc', indexedAt: '2026-01-02T03:04:05Z', record: { text: 'Hi #Clay #مرحبا' },
    likeCount: 4, replyCount: 1, repostCount: 2, quoteCount: 1,
    embed: { $type: 'app.bsky.embed.recordWithMedia#view', media: { $type: 'app.bsky.embed.images#view', images: [{ thumb: 't' }, {}] } },
  }, 'a.bsky.social', 100);
  assert.deepEqual([p.type, p.imageUrl, p.shares, p.reach, p.hashtags], ['carousel', 't', 3, null, ['clay', 'مرحبا']]);
  assert.equal(toCsv(['a'], [['=1+1'], ['x,"y"'], [-5]]), '\ufeffa\r\n\'=1+1\r\n"x,""y"""\r\n-5\r\n');
});

test('YouTube: links are understood, videos are mapped, key problems are explained', async () => {
  const { createYouTube } = await import('../services/providers/youtube.js');
  const id = `UC${'a'.repeat(22)}`;
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
  const urls = [];
  const video = (n, extra) => ({ id: `v${n}`, snippet: { title: `Video ${n} #Clay`, description: '#مرحبا', publishedAt: '2026-05-01T10:00:00Z', liveBroadcastContent: 'none', thumbnails: { medium: { url: 'm' } }, ...extra }, statistics: { viewCount: '900', likeCount: '50' } });
  let hidden = false;
  const fetchImpl = async (url) => {
    urls.push(url);
    if (url.includes('/channels')) return json({ items: [{ snippet: { title: 'Clay', customUrl: '@ClayTV' }, statistics: { subscriberCount: '1230', hiddenSubscriberCount: hidden }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] });
    if (url.includes('/playlistItems')) return json(url.includes('pageToken=p2') ? { items: [{ contentDetails: { videoId: 'v2' } }] } : { nextPageToken: 'p2', items: [{ contentDetails: { videoId: 'v1' } }] });
    return json({ items: [url.includes('id=v1') ? video(1) : video(2, { liveBroadcastContent: 'upcoming' })] });
  };
  const yt = createYouTube('secret', { fetchImpl });
  for (const s of ['@ClayTV', 'claytv', 'https://www.youtube.com/@ClayTV/videos?x=1', 'https://m.youtube.com/c/ClayTV']) assert.equal(yt.normalize(s), 'claytv');
  assert.equal(yt.normalize(`https://youtube.com/channel/${id}`), id);
  assert.equal(yt.normalize('https://www.youtube.com/@%D9%82%D9%86%D8%A7%D8%A9'), 'قناة');
  assert.throws(() => yt.normalize('https://www.youtube.com/watch?v=abc'), { status: 400 });
  const data = await yt.fetch({ username: id, today: '2026-05-02' });
  assert.ok(urls[0].includes(`id=${id}`));
  assert.deepEqual([data.username, data.followers, data.posts.length], ['claytv', 1230, 1]);
  const [p] = data.posts;
  assert.deepEqual([p.views, p.likes, p.comments, p.shares, p.hashtags], [900, 50, 0, null, ['clay', 'مرحبا']]);
  hidden = true;
  assert.deepEqual((await yt.fetch({ username: 'claytv', today: '2026-05-02' })).snapshots, []);
  const bad = (status, body) => createYouTube('secret', { fetchImpl: async () => json(body, status) }).fetch({ username: 'a', today: '2026-05-02' });
  await assert.rejects(bad(400, { error: { message: 'API key not valid.' } }), /key is not valid/);
  await assert.rejects(bad(403, { error: { errors: [{ reason: 'quotaExceeded' }] } }), /daily limit/);
  await assert.rejects(bad(403, { error: { details: [{ reason: 'API_KEY_HTTP_REFERRER_BLOCKED' }] } }), /blocked this YouTube key/);
  await assert.rejects(bad(200, {}), { status: 404 });
});

test('YouTube: a live account and older sample accounts sync side by side, end to end', async () => {
  const eve = as(await signUp('eve'));
  await eve.post('/api/accounts', { platform: 'youtube', username: 'oldsample' });
  const original = providers.youtube;
  const { createYouTube } = await import('../services/providers/youtube.js');
  const recent = new Date(Date.now() - 86400000).toISOString();
  providers.youtube = createYouTube('k', { fetchImpl: async (url) => new Response(JSON.stringify(
    url.includes('/channels') ? { items: [{ snippet: { title: 'Me', customUrl: '@me' }, statistics: { subscriberCount: '200' }, contentDetails: { relatedPlaylists: { uploads: 'UU' } } }] }
      : url.includes('/playlistItems') ? { items: [{ contentDetails: { videoId: 'x' } }] }
        : { items: [{ id: 'x', snippet: { title: 'Hi', publishedAt: recent, thumbnails: {} }, statistics: { viewCount: '40', likeCount: '9', commentCount: '1' } }] },
  )) });
  assert.equal((await eve.post('/api/accounts', { platform: 'youtube', username: 'https://youtube.com/@Me' })).status, 201);
  assert.equal((await eve.post('/api/accounts', { platform: 'youtube', username: `UC${'b'.repeat(22)}` })).status, 409);
  const { accounts, live } = (await eve.get('/api/accounts')).body;
  assert.deepEqual([accounts.map((a) => a.source), live.includes('youtube')], [['sample', 'live'], true]);
  for (const a of accounts) assert.equal((await eve.post(`/api/accounts/${a._id}/sync`)).status, 200);
  const post = (await eve.get('/api/posts?q=Hi&limit=50')).body.posts.find((p) => p.caption === 'Hi');
  assert.deepEqual([post.views, post.shares, post.engagementRate], [40, null, 5]);
  assert.equal((await eve.del(`/api/accounts/${accounts[0]._id}`)).status, 204);
  assert.equal((await eve.get('/api/analytics/overview')).body.totals.engagement, 5);
  const { report } = (await eve.post('/api/reports', { period: 'weekly' })).body;
  assert.equal((await eve.get(`/api/reports/${report._id}/pdf`)).status, 200);
  providers.youtube = original;
  assert.equal((await eve.post(`/api/accounts/${accounts[1]._id}/sync`)).status, 503);
});
