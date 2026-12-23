import mongoose from 'mongoose';
import { Account, Post, Snapshot } from '../models/index.js';
import { addDays, daysBetween, endOf, startOf } from './dates.js';

export const LEVELS = { low: { $lt: 2 }, medium: { $gte: 2, $lt: 6 }, high: { $gte: 6 } };
const oid = (id) => new mongoose.Types.ObjectId(String(id));

export function postMatch(user, { platform, type, level, from, to, q, hashtag }) {
  const match = { user: oid(user) };
  if (platform) match.platform = platform;
  if (type) match.type = type;
  if (level) match.engagementRate = LEVELS[level];
  if (hashtag) match.hashtags = hashtag;
  if (from) match.publishedAt = { $gte: startOf(from), $lte: endOf(to) };
  if (q) match.caption = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  return match;
}

const SUMS = {
  posts: { $sum: 1 }, likes: { $sum: '$likes' }, comments: { $sum: '$comments' }, shares: { $sum: '$shares' },
  reach: { $sum: '$reach' }, impressions: { $sum: '$impressions' },
  reported: { $sum: { $cond: [{ $eq: ['$reach', null] }, 0, 1] } }, audience: { $sum: '$followersAtPost' },
};
const EMPTY = { posts: 0, likes: 0, comments: 0, shares: 0, reach: 0, impressions: 0, reported: 0, audience: 0 };
const add = (a, b) => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, a[k] + (b[k] || 0)]));

/** Engagement rate = interactions per post as a share of followers when it was posted. */
const finish = ({ audience, reported, ...t }) => ({
  ...t,
  reach: reported ? t.reach : null,
  impressions: reported ? t.impressions : null,
  engagement: audience ? ((t.likes + t.comments + t.shares) / audience) * 100 : null,
});

const group = (by) => [{ $group: { _id: by, ...SUMS } }];

export function bucketOf(from, to) {
  const days = daysBetween(from, to) + 1;
  return days <= 45 ? 'day' : days <= 200 ? 'week' : 'month';
}
function bucketStart(date, bucket, from) {
  if (bucket === 'day') return date;
  if (bucket === 'month') return `${date.slice(0, 7)}-01`;
  return addDays(from, Math.floor(daysBetween(from, date) / 7) * 7);
}

/** Follower totals and history. Net change only counts accounts that already had data at the start. */
async function audience(user, { platform, from, to }, bucket) {
  const accounts = await Account.find({ user, ...(platform && { platform }) }).lean();
  const ids = accounts.map((a) => a._id);
  const rows = await Snapshot.find({ account: { $in: ids }, date: { $gte: addDays(from, -1), $lte: to } }).sort('date').lean();
  const byAccount = new Map(accounts.map((a) => [String(a._id), { platform: a.platform, rows: [] }]));
  for (const r of rows) byAccount.get(String(r.account)).rows.push(r);

  let followers = 0; let following = 0; let growth = 0; let baseline = 0;
  const buckets = new Map();
  for (let d = from; d <= to; d = addDays(d, 1)) buckets.set(bucketStart(d, bucket, from), {});
  const perPlatform = {};

  for (const { platform: p, rows: list } of byAccount.values()) {
    if (!list.length) continue;
    const first = list[0].followers;
    const last = list.at(-1);
    followers += last.followers;
    following += last.following;
    perPlatform[p] ??= { followers: 0, growth: 0 };
    perPlatform[p].followers += last.followers;
    if (list.length > 1) {
      growth += last.followers - first;
      baseline += first;
      perPlatform[p].growth += last.followers - first;
    }
    const inBucket = new Map();
    for (const r of list) if (r.date >= from) inBucket.set(bucketStart(r.date, bucket, from), r.followers);
    for (const [start, n] of inBucket) {
      const b = buckets.get(start);
      b[p] ??= { total: 0, net: 0 };
      b[p].total += n;
      b[p].net += n - first;
    }
  }
  return {
    followers: rows.length ? followers : null, following: rows.length ? following : null, growth: baseline ? growth : null, growthRate: baseline ? (growth / baseline) * 100 : null, perPlatform,
    history: [...buckets].map(([date, platforms]) => ({ date, platforms })),
  };
}

export async function overview(user, filter) {
  const { from, to } = filter;
  const bucket = bucketOf(from, to);
  const span = daysBetween(from, to) + 1;
  const prevRange = { from: addDays(from, -span), to: addDays(from, -1) };

  const [[facets], prevRows, people] = await Promise.all([
    Post.aggregate([
      { $match: postMatch(user, filter) },
      { $facet: {
        days: group({ date: { $dateToString: { format: '%Y-%m-%d', date: '$publishedAt' } }, platform: '$platform' }),
        types: group('$type'),
        slots: group({ day: { $dayOfWeek: '$publishedAt' }, hour: { $floor: { $divide: [{ $hour: '$publishedAt' }, 3] } } }),
        hashtags: [{ $unwind: '$hashtags' }, ...group('$hashtags'), { $sort: { posts: -1, _id: 1 } }, { $limit: 30 }],
      } },
    ]),
    Post.aggregate([{ $match: postMatch(user, { ...filter, ...prevRange }) }, ...group(null)]),
    audience(user, filter, bucket),
  ]);

  let total = EMPTY;
  const platforms = {};
  const series = new Map(people.history.map((h) => [h.date, EMPTY]));
  for (const row of facets.days) {
    total = add(total, row);
    platforms[row._id.platform] = add(platforms[row._id.platform] || EMPTY, row);
    const key = bucketStart(row._id.date, bucket, from);
    series.set(key, add(series.get(key), row));
  }
  const totals = finish(total);
  const named = (rows) => rows.map(({ _id, ...r }) => ({ name: _id, ...finish(add(EMPTY, r)) }));
  const types = named(facets.types).sort((a, b) => b.engagement - a.engagement);
  const hashtags = named(facets.hashtags);
  const slots = facets.slots.map(({ _id, ...r }) => ({ day: _id.day - 1, hour: _id.hour * 3, ...finish(add(EMPTY, r)) }));

  return {
    range: { from, to, bucket },
    totals: { ...totals, followers: people.followers, following: people.following, growth: people.growth, growthRate: people.growthRate },
    previous: prevRows.length ? finish(add(EMPTY, prevRows[0])) : null,
    series: [...series].map(([date, r]) => ({ date, ...finish(r) })),
    followers: people.history,
    platforms: Object.entries({ ...people.perPlatform, ...platforms }).map(([name]) => ({
      name, ...finish(platforms[name] || EMPTY), ...(people.perPlatform[name] || { followers: 0, growth: 0 }),
    })).sort((a, b) => b.followers - a.followers),
    types, hashtags, slots,
    insights: insights({ totals, types, hashtags, slots }),
  };
}

const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
const MIN_POSTS = 3;

/** Plain comparisons against the average. Ignores anything backed by fewer than three posts. */
function insights({ totals, types, hashtags, slots }) {
  const avg = totals.engagement;
  if (!avg || totals.posts < 8) return [];
  const enough = (r) => r.posts >= MIN_POSTS;
  const best = (rows) => rows.filter(enough).sort((a, b) => b.engagement - a.engagement)[0];
  const out = [];
  const push = (r, title) => {
    if (!r) return;
    const lift = (r.engagement / avg - 1) * 100;
    if (lift >= 5) out.push({ title, lift: Math.round(lift), rate: r.engagement, posts: r.posts });
  };
  const slot = best(slots);
  const hh = (h) => `${String(h % 24).padStart(2, '0')}:00`;
  push(slot, slot && `Post on ${DAYS[slot.day]}, ${hh(slot.hour)}–${hh(slot.hour + 3)} UTC`);
  const type = types.filter(enough).length > 1 ? best(types) : null;
  push(type, type && `Make more ${{ image: 'image posts', video: 'videos', carousel: 'carousels', text: 'text posts', link: 'link posts' }[type.name]}`);
  const tag = best(hashtags);
  push(tag, tag && `Use #${tag.name} again`);
  return out;
}
