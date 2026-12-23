import { useSearchParams } from 'react-router-dom';
import { addDays, isoToday } from './format.js';

export const RANGES = { 7: 'Last 7 days', 30: 'Last 30 days', 90: 'Last 90 days', 365: 'Last 12 months', custom: 'Custom dates' };

/** Filters live in the URL, so a view can be bookmarked and carries over between pages. */
export function useFilters(defaultRange = '30') {
  const [params, setParams] = useSearchParams();
  const get = (k) => params.get(k) || '';
  const range = RANGES[get('range')] ? get('range') : defaultRange;
  const to = range === 'custom' ? get('to') || isoToday() : isoToday();
  const from = range === 'custom' ? get('from') || addDays(to, -29) : addDays(to, 1 - Number(range));

  const set = (changes) => {
    // Read the address bar, not the last render: two quick changes would otherwise overwrite each other.
    const next = new URLSearchParams(window.location.search);
    if (!('page' in changes)) next.delete('page');
    for (const [k, v] of Object.entries(changes)) v ? next.set(k, v) : next.delete(k);
    setParams(next, { replace: true });
  };

  return { params: { platform: get('platform'), type: get('type'), level: get('level'), from, to }, range, get, set };
}
