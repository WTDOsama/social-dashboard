export const PLATFORMS = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', x: 'X', bluesky: 'Bluesky' };
export const TYPES = { image: 'Image', video: 'Video', carousel: 'Carousel', text: 'Text', link: 'Link' };
export const LEVELS = { low: 'Low, under 2%', medium: 'Medium, 2–6%', high: 'High, 6% and up' };

const full = new Intl.NumberFormat('en');
const short = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const none = (n) => n === null || n === undefined;
export const num = (n) => (none(n) ? '–' : full.format(Math.round(n)));
export const compact = (n) => (none(n) ? '–' : Math.abs(n) < 10000 ? full.format(Math.round(n)) : short.format(n));
// Very large accounts have rates far below 0.1%, so small values keep more digits.
export const rate = (n) => n.toFixed(n > 0 && n < 0.1 ? 3 : 1);
export const pct = (n) => (none(n) ? '–' : `${rate(n)}%`);
export const signed = (n) => (none(n) ? '–' : `${n > 0 ? '+' : n < 0 ? '−' : ''}${full.format(Math.abs(Math.round(n)))}`);

const DAY = 86400000;
export const isoToday = () => new Date().toISOString().slice(0, 10);
export const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);

const day = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayYear = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const month = new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit', timeZone: 'UTC' });
export const shortDate = (d, bucket) => (bucket === 'month' ? month : day).format(new Date(d));
export const longDate = (d) => dayYear.format(new Date(d));

export function ago(d) {
  const mins = Math.round((Date.now() - new Date(d)) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)} h ago`;
  return longDate(d);
}
export const query = (params) => new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
