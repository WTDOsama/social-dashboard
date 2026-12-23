import { addDays, daysBetween, endOf, iso, startOf } from './dates.js';

// The same calculations as server/services/analytics.js, on arrays instead of MongoDB.
// server/tests checks that both give identical results.
const LEVELS = { low: (r) => r < 2, medium: (r) => r >= 2 && r < 6, high: (r) => r >= 6 };

export function filterPosts(posts, { platform, type, level, from, to, q, hashtag }) {
  const [start, end] = [from && startOf(from), endOf(to || iso(Date.now()))];
  return posts.filter((p) => (!platform || p.platform === platform) && (!type || p.type === type)
    && (!level || LEVELS[level](p.engagementRate)) && (!hashtag || p.hashtags.includes(hashtag))
    && (!start || (p.publishedAt >= start && p.publishedAt <= end))
    && (!q || p.caption.toLowerCase().includes(q.toLowerCase())));
}

function sum(posts) {
  const t = { posts: posts.length, likes: 0, comments: 0, shares: 0, reach: 0, impressions: 0 };
  let audience = 0; let reported = false;
  for (const p of posts) {
    for (const k of ['likes', 'comments', 'shares', 'reach', 'impressions']) t[k] += p[k] || 0;
    audience += p.followersAtPost;
    if (p.reach !== null) reported = true;
  }
  return {
    ...t, reach: reported ? t.reach : null, impressions: reported ? t.impressions : null,
    engagement: audience ? ((t.likes + t.comments + t.shares) / audience) * 100 : null,
  };
}
function group(posts, keysOf) {
  const map = new Map();
  for (const p of posts) for (const k of [keysOf(p)].flat()) map.has(k) ? map.get(k).push(p) : map.set(k, [p]);
  return [...map].map(([name, list]) => ({ name, ...sum(list) }));
}

export function overview({ accounts, posts, snapshots }, filter) {
  const { platform, from, to } = filter;
  const span = daysBetween(from, to) + 1;
  const bucket = span <= 45 ? 'day' : span <= 200 ? 'week' : 'month';
  const startOfBucket = (d) => (bucket === 'day' ? d : bucket === 'month' ? `${d.slice(0, 7)}-01` : addDays(from, Math.floor(daysBetween(from, d) / 7) * 7));
  const found = filterPosts(posts, filter);
  const before = filterPosts(posts, { ...filter, from: addDays(from, -span), to: addDays(from, -1) });

  const history = new Map();
  for (let d = from; d <= to; d = addDays(d, 1)) history.set(startOfBucket(d), {});
  const people = { followers: 0, following: 0, growth: 0 };
  const perPlatform = {};
  let baseline = 0; let any = false;
  for (const a of accounts.filter((x) => !platform || x.platform === platform)) {
    const rows = (snapshots.get(a._id) || []).filter((s) => s.date >= addDays(from, -1) && s.date <= to);
    if (!rows.length) continue;
    any = true;
    const [first, last] = [rows[0].followers, rows.at(-1)];
    const p = (perPlatform[a.platform] ??= { followers: 0, growth: 0 });
    people.followers += last.followers; people.following += last.following; p.followers += last.followers;
    if (rows.length > 1) { people.growth += last.followers - first; p.growth += last.followers - first; baseline += first; }
    const inBucket = new Map(rows.filter((r) => r.date >= from).map((r) => [startOfBucket(r.date), r.followers]));
    for (const [d, n] of inBucket) {
      const b = (history.get(d)[a.platform] ??= { total: 0, net: 0 });
      b.total += n; b.net += n - first;
    }
  }

  const byBucket = new Map(group(found, (p) => startOfBucket(iso(p.publishedAt))).map((r) => [r.name, r]));
  const byPlatform = new Map(group(found, (p) => p.platform).map((r) => [r.name, r]));
  const totals = sum(found);
  const types = group(found, (p) => p.type).sort((a, b) => b.engagement - a.engagement);
  const hashtags = group(found, (p) => p.hashtags).sort((a, b) => b.posts - a.posts || (a.name < b.name ? -1 : 1)).slice(0, 30);
  const slots = group(found, (p) => `${p.publishedAt.getUTCDay()}-${Math.floor(p.publishedAt.getUTCHours() / 3) * 3}`)
    .map(({ name, ...r }) => ({ day: Number(name.split('-')[0]), hour: Number(name.split('-')[1]), ...r }));
  const empty = sum([]);

  return {
    range: { from, to, bucket },
    totals: { ...totals, followers: any ? people.followers : null, following: any ? people.following : null, growth: baseline ? people.growth : null, growthRate: baseline ? (people.growth / baseline) * 100 : null },
    previous: before.length ? sum(before) : null,
    series: [...history.keys()].map((date) => { const { name, ...r } = byBucket.get(date) || empty; return { date, ...r }; }),
    followers: [...history].map(([date, platforms]) => ({ date, platforms })),
    platforms: [...new Set([...Object.keys(perPlatform), ...byPlatform.keys()])]
      .map((name) => ({ ...empty, ...byPlatform.get(name), name, ...(perPlatform[name] || { followers: 0, growth: 0 }) }))
      .sort((a, b) => b.followers - a.followers),
    types, hashtags, slots, insights: insights({ totals, types, hashtags, slots }),
  };
}

const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
const FORMATS = { image: 'image posts', video: 'videos', carousel: 'carousels', text: 'text posts', link: 'link posts' };
function insights({ totals, types, hashtags, slots }) {
  if (!totals.engagement || totals.posts < 8) return [];
  const enough = (r) => r.posts >= 3;
  const best = (rows) => rows.filter(enough).sort((a, b) => b.engagement - a.engagement)[0];
  const hh = (h) => `${String(h % 24).padStart(2, '0')}:00`;
  const slot = best(slots); const type = types.filter(enough).length > 1 && best(types); const tag = best(hashtags);
  return [
    slot && [slot, `Post on ${DAYS[slot.day]}, ${hh(slot.hour)}–${hh(slot.hour + 3)} UTC`],
    type && [type, `Make more ${FORMATS[type.name]}`],
    tag && [tag, `Use #${tag.name} again`],
  ].filter(Boolean).map(([r, title]) => ({ title, lift: (r.engagement / totals.engagement - 1) * 100, rate: r.engagement, posts: r.posts }))
    .filter((i) => i.lift >= 5).map((i) => ({ ...i, lift: Math.round(i.lift) }));
}
