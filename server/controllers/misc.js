import { z } from 'zod';
import { HttpError } from '../middleware/errors.js';
import { date, rangeFilter } from '../middleware/validate.js';
import { Account, Goal, Notification, Post } from '../models/index.js';
import { overview } from '../services/analytics.js';
import { startOf, today } from '../services/dates.js';
import { subscribe } from '../services/events.js';

export async function getOverview(req, res) {
  res.json(await overview(req.user._id, rangeFilter.parse(req.query)));
}

export async function listNotifications(req, res) {
  const user = req.user._id;
  const [notifications, unread] = await Promise.all([
    Notification.find({ user }).sort('-updatedAt').limit(40).lean(),
    Notification.countDocuments({ user, read: false }),
  ]);
  res.json({ notifications, unread });
}
export async function readNotifications(req, res) {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true }, { timestamps: false });
  res.status(204).end();
}

const followersOf = async (user) => (await Account.find({ user }, 'followers').lean()).reduce((n, a) => n + a.followers, 0);

export async function listGoals(req, res) {
  const user = req.user._id;
  const goals = await Goal.find({ user }).sort('deadline').lean();
  const followers = await followersOf(user);
  res.json({
    goals: await Promise.all(goals.map(async (g) => {
      let current = followers;
      if (g.metric !== 'followers') {
        const [sum] = await Post.aggregate([
          { $match: { user, publishedAt: { $gte: startOf(g.startDate) } } },
          { $group: { _id: null, likes: { $sum: '$likes' }, comments: { $sum: '$comments' }, posts: { $sum: 1 } } },
        ]);
        current = sum?.[g.metric] || 0;
      }
      const progress = Math.min(1, Math.max(0, (current - g.startValue) / (g.target - g.startValue)));
      return { ...g, current, progress };
    })),
  });
}
export async function createGoal(req, res) {
  const body = z.object({
    metric: z.enum(['followers', 'likes', 'comments', 'posts'], 'Choose what to track.'),
    target: z.coerce.number('Enter a target number.').int('Use a whole number.').positive('Enter a target above zero.').max(1e10, 'That target is too large.'),
    deadline: date.refine((d) => d > today(), 'Choose a date in the future.'),
  }).parse(req.body);
  const startValue = body.metric === 'followers' ? await followersOf(req.user._id) : 0;
  if (body.target <= startValue) throw new HttpError(400, `You already have ${startValue.toLocaleString('en')} followers. Set a higher target.`);
  res.status(201).json({ goal: await Goal.create({ ...body, user: req.user._id, startValue, startDate: today() }) });
}
export async function deleteGoal(req, res) {
  await Goal.deleteOne({ _id: req.params.id, user: req.user._id });
  res.status(204).end();
}

export function stream(req, res) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
  res.write('event: ready\ndata: {}\n\n');
  const unsubscribe = subscribe(req.user._id, res);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { clearInterval(ping); unsubscribe(); });
}
