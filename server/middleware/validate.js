import { z } from 'zod';
import { PLATFORMS, POST_TYPES } from '../models/index.js';
import { addDays, daysBetween, today } from '../services/dates.js';

const blank = (schema) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());
export const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Dates must look like 2026-01-31.').refine((d) => {
  const t = Date.parse(d);
  return !Number.isNaN(t) && new Date(t).toISOString().startsWith(d);
}, 'That date does not exist.');

export const filterShape = {
  platform: blank(z.enum(PLATFORMS)),
  type: blank(z.enum(POST_TYPES)),
  level: blank(z.enum(['low', 'medium', 'high'])),
  from: blank(date),
  to: blank(date),
};

/** Analytics always need a date range; the default is the last 30 days. */
export const rangeFilter = z.object(filterShape).transform((f, ctx) => {
  const to = f.to || today();
  const from = f.from || addDays(to, -29);
  if (from > to) ctx.addIssue({ code: 'custom', message: 'The start date must be before the end date.' });
  if (daysBetween(from, to) > 1100) ctx.addIssue({ code: 'custom', message: 'Choose a range of three years or less.' });
  return { ...f, from, to };
});
