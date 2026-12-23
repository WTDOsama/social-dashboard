import { addDays, daysBetween } from '../dates.js';
import { ProviderError } from '../http.js';

// Generated data for platforms whose APIs need an approved developer app.
// Seeded by account and date, so the same day always produces the same numbers.
// To go live, write a module with the same normalize/fetch shape as bluesky.js
// and register it in providers/index.js.

function rng(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PROFILE = {
  instagram: { base: 9800, growth: 13, perDay: 0.45, rate: 0.062, types: ['image', 'carousel', 'carousel', 'video'], hours: [8, 12, 18, 19] },
  tiktok: { base: 4100, growth: 16, perDay: 0.35, rate: 0.085, types: ['video'], hours: [17, 19, 20, 21] },
  youtube: { base: 2600, growth: 4, perDay: 0.12, rate: 0.05, types: ['video'], hours: [15, 16, 17] },
  x: { base: 1900, growth: 1.5, perDay: 0.5, rate: 0.018, types: ['text', 'text', 'link', 'image'], hours: [9, 11, 13, 16] },
};

const IDEAS = [
  ['wheel', 'Slowing the wheel down for the final pull. This is where most of my bowls used to collapse.', ['pottery', 'wheelthrowing']],
  ['wheel', 'Centering takes thirty seconds now. It took me most of a year to get there.', ['pottery', 'process']],
  ['wheel', 'Same clay, same weight, five very different bowls.', ['wheelthrowing', 'process']],
  ['kiln', 'Opened the kiln this morning. Two cracked, twenty-six survived.', ['kilnopening', 'ceramics']],
  ['kiln', 'Cone 6, slow cool. The blues finally broke the way I wanted.', ['kilnopening', 'glaze']],
  ['bowls', 'New batch of sea-green bowls is on the shelf. Forty made, no two alike.', ['ceramics', 'shopupdate']],
  ['bowls', 'Glaze test number eleven is the keeper. Recipe in the comments.', ['glaze', 'ceramics']],
  ['class', 'Saturday beginners group. Nobody left without at least one wobbly cup.', ['potteryclass', 'studio']],
  ['class', 'Next six-week course opens for booking on Monday.', ['potteryclass', 'studio']],
  ['mug', 'The speckled mug is back. Holds exactly one proper coffee.', ['shopupdate', 'handmade']],
  ['wheel', 'Three kilos of clay, one attempt, no second take.', ['wheelthrowing', 'pottery']],
  ['wheel', 'Trimming day. The floor looks worse than the pots.', ['process', 'studio']],
  ['kiln', 'Bisque load going in tonight. Fingers crossed for the tall ones.', ['kilnopening', 'pottery']],
  ['kiln', 'What a full kiln looks like after eighteen hours of cooling.', ['kilnopening', 'ceramics']],
  ['bowls', 'Stacked, wrapped and heading to the winter market.', ['shopupdate', 'handmade']],
  ['bowls', 'One glaze, three clays, three completely different greens.', ['glaze', 'process']],
  ['class', 'First time at the wheel for everyone at this table.', ['potteryclass', 'handmade']],
  ['class', 'Glazing night with the Thursday group.', ['potteryclass', 'glaze']],
  ['mug', 'Seconds shelf is open. Tiny flaws, half price.', ['shopupdate', 'ceramics']],
  ['mug', 'Tested this one with my own coffee for a month before selling it.', ['handmade', 'ceramics']],
  ['wheel', 'A quiet hour in the studio before class starts.', ['studio', 'pottery']],
  ['mug', 'Pulled handles or rolled handles? I keep changing my mind.', ['process', 'handmade']],
  ['mug', 'How thick should a mug handle be? Thicker than you think.', ['handmade', 'process']],
];
const BOOST = { kilnopening: 1.55, process: 1.2, potteryclass: 0.75, shopupdate: 0.8 };

export default {
  source: 'sample',
  normalize(username) {
    const name = username.trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9._-]{2,30}$/.test(name)) throw new ProviderError('Use 2 to 30 letters, numbers, dots, dashes or underscores.', 400);
    return name;
  },
  async fetch({ platform, username, today, last, since }) {
    const p = PROFILE[platform];
    const scale = 0.7 + rng(`${platform}:${username}`)() * 0.6;
    // Restart from the last known day: a post due later that day may be out by now.
    const start = last?.date ?? addDays(today, -729);
    let followers = last?.followers ?? Math.round(p.base * scale);
    let following = last?.following ?? Math.round(180 + 300 * scale);
    const snapshots = [];
    const posts = [];

    for (let i = 0; i <= daysBetween(start, today); i++) {
      const date = addDays(start, i);
      const r = rng(`${platform}:${username}:${date}`);
      const season = 1 + 0.45 * Math.sin(Date.parse(date) / 86400000 / 23);
      const change = Math.round(p.growth * scale * season * (r() * 1.9 - 0.25));
      const followed = [r(), r()];
      if (date !== last?.date) {
        followers = Math.max(0, followers + change);
        if (followed[0] < 0.12) following += followed[1] < 0.75 ? 1 : -1;
        snapshots.push({ date, followers, following });
      }

      if (r() >= p.perDay) continue;
      // Step through the list so nearby posts and platforms don't repeat a caption.
      const step = (Date.parse(date) / 86400000) * 7 + platform.length * 5 + platform.charCodeAt(0);
      const [image, caption, hashtags] = IDEAS[step % IDEAS.length];
      const type = p.types[Math.floor(r() * p.types.length)];
      const hour = p.hours[Math.floor(r() * p.hours.length)];
      const publishedAt = new Date(`${date}T${String(hour).padStart(2, '0')}:${String(Math.floor(r() * 60)).padStart(2, '0')}:00Z`);
      const weekend = [0, 6].includes(publishedAt.getUTCDay()) ? 1.25 : 1;
      const boost = hashtags.reduce((b, t) => b * (BOOST[t] || 1), 1) * (type === 'video' ? 1.3 : type === 'carousel' ? 1.15 : 1) * weekend * (hour >= 18 ? 1.2 : 1);
      const interactions = followers * p.rate * boost * (0.45 + r() * 1.1);
      const reach = Math.round(followers * (0.35 + r() * 0.7) * Math.max(0.8, boost));
      if (publishedAt > new Date() || (since && publishedAt <= since)) continue; // not out yet, or already stored
      posts.push({
        externalId: `${date}`, type, caption, hashtags, publishedAt,
        imageUrl: type === 'text' || type === 'link' ? null : `/samples/${image}.jpg`,
        likes: Math.round(interactions * 0.86),
        comments: Math.round(interactions * (0.06 + r() * 0.05)),
        shares: Math.round(interactions * (0.02 + r() * 0.05)),
        reach, impressions: Math.round(reach * (1.15 + r() * 0.4)),
        followersAtPost: followers,
      });
    }
    return { displayName: username, followers, following, snapshots, posts };
  },
};
