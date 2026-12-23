import { shortDate } from '../services/format.js';

export const axis = { tickLine: false, axisLine: false, tick: { fill: 'var(--muted)', fontSize: 12 } };
export const margin = { top: 8, right: 8, bottom: 0, left: 0 };

export function Tip({ active, payload, label, bucket, format }) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p) => p.value !== null && p.value !== undefined);
  return (
    <div className="tip">
      <span>{bucket === 'week' ? 'Week from ' : ''}{shortDate(label, bucket)}</span>
      {rows.length === 0 && <div>No posts</div>}
      {rows.map((p) => <div key={p.dataKey}><i style={{ background: p.color || p.fill }} />{p.name}<strong>{format(p.value)}</strong></div>)}
    </div>
  );
}
