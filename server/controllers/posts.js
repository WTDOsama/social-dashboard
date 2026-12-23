import { z } from 'zod';
import { filterShape } from '../middleware/validate.js';
import { Post } from '../models/index.js';
import { today } from '../services/dates.js';
import { postMatch } from '../services/analytics.js';
import { toCsv } from '../services/csv.js';

const SORTS = ['publishedAt', 'likes', 'comments', 'shares', 'engagementRate'];
const query = z.object({
  ...filterShape,
  q: z.string().trim().max(100).optional(),
  hashtag: z.string().trim().toLowerCase().max(100).optional(),
  sort: z.enum(SORTS).default('publishedAt'),
  dir: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
}).transform((f) => ({ ...f, ...((f.from || f.to) && { from: f.from || '2000-01-01', to: f.to || today() }) }));

const sortOf = ({ sort, dir }) => ({ [sort]: dir === 'asc' ? 1 : -1, _id: 1 });

export async function list(req, res) {
  const f = query.parse(req.query);
  const match = postMatch(req.user._id, f);
  const [posts, total] = await Promise.all([
    Post.find(match).sort(sortOf(f)).skip((f.page - 1) * f.limit).limit(f.limit).populate('account', 'username source').lean(),
    Post.countDocuments(match),
  ]);
  res.json({ posts, total, page: f.page, pages: Math.max(1, Math.ceil(total / f.limit)) });
}

export async function exportCsv(req, res) {
  const f = query.parse(req.query);
  const posts = await Post.find(postMatch(req.user._id, f)).sort(sortOf(f)).limit(10000).populate('account', 'username').lean();
  res.attachment('posts.csv').type('text/csv').send(toCsv(
    ['published_at', 'platform', 'account', 'type', 'caption', 'likes', 'comments', 'shares', 'views', 'reach', 'impressions', 'engagement_rate_percent', 'url'],
    posts.map((p) => [p.publishedAt.toISOString(), p.platform, p.account?.username, p.type, p.caption, p.likes, p.comments, p.shares, p.views, p.reach, p.impressions, Number(p.engagementRate.toFixed(3)), p.permalink]),
  ));
}
