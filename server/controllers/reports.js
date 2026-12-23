import { z } from 'zod';
import { HttpError } from '../middleware/errors.js';
import { PERIODS, PLATFORMS, Post, Report } from '../models/index.js';
import { overview, postMatch } from '../services/analytics.js';
import { toCsv } from '../services/csv.js';
import { addDays, today } from '../services/dates.js';
import { notify } from '../services/notify.js';
import { writePdf } from '../services/pdf.js';

const LENGTH = { daily: 1, weekly: 7, monthly: 30, yearly: 365 };
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export async function list(req, res) {
  res.json({ reports: await Report.find({ user: req.user._id }).sort('-createdAt').limit(50).select('-data.series -data.followers -data.slots') });
}

export async function create(req, res) {
  const { period, platform } = z.object({ period: z.enum(PERIODS, 'Choose a period.'), platform: z.enum(PLATFORMS).optional() }).parse(req.body);
  // Reports end yesterday, so they only contain complete days.
  const to = addDays(today(), -1);
  const from = addDays(to, 1 - LENGTH[period]);
  const data = await overview(req.user._id, { from, to, platform });
  data.topPosts = await Post.find(postMatch(req.user._id, { from, to, platform })).sort('-engagementRate').limit(5)
    .select('caption platform type publishedAt likes comments shares engagementRate permalink').lean();
  const report = await Report.create({ user: req.user._id, period, platform, from, to, data });
  await notify(req.user._id, { type: 'report', key: `report:${report.id}`, link: '/reports', message: `${cap(period)} report is ready` });
  res.status(201).json({ report });
}

const find = async (req) => {
  const report = await Report.findOne({ _id: req.params.id, user: req.user._id }).lean();
  if (!report) throw new HttpError(404, 'That report no longer exists.');
  return report;
};

export async function download(req, res) {
  const report = await find(req);
  const name = `${report.period}-report-${report.to}`;
  if (req.params.format === 'pdf') {
    res.attachment(`${name}.pdf`).type('application/pdf');
    return writePdf(report, req.user, res);
  }
  if (req.params.format !== 'csv') throw new HttpError(404, 'Reports are available as PDF or CSV.');
  const cols = ['posts', 'likes', 'comments', 'shares', 'reach', 'impressions'];
  const row = (label, r) => [label, ...cols.map((c) => r[c]), r.engagement === null ? null : Number(r.engagement.toFixed(3))];
  res.attachment(`${name}.csv`).type('text/csv').send(toCsv(
    [`${report.data.range.bucket}_starting`, ...cols, 'engagement_rate_percent', 'followers'],
    [...report.data.series.map((r, i) => {
      const people = Object.values(report.data.followers[i].platforms);
      return [...row(r.date, r), people.length ? people.reduce((n, p) => n + p.total, 0) : null];
    }), [...row('total', report.data.totals), report.data.totals.followers]],
  ));
}

export async function remove(req, res) {
  await Report.deleteOne({ _id: req.params.id, user: req.user._id });
  res.status(204).end();
}
