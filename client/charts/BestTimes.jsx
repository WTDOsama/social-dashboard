import { pct, rate } from '../services/format.js';

const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];

export default function BestTimes({ slots }) {
  const hours = [...new Set(slots.map((s) => s.hour))].sort((a, b) => a - b);
  const max = Math.max(...slots.map((s) => s.engagement), 0.1);
  const at = (day, hour) => slots.find((s) => s.day === day && s.hour === hour);
  const hh = (h) => String(h).padStart(2, '0');
  return (
    <table className="heatmap">
      <thead><tr><td />{hours.map((h) => <th key={h} scope="col">{hh(h)}–{hh(h + 3)}</th>)}</tr></thead>
      <tbody>
        {DAYS.map(([d, label]) => (
          <tr key={d}>
            <th scope="row">{label}</th>
            {hours.map((h) => {
              const s = at(d, h);
              const strength = s ? s.engagement / max : 0;
              return <td key={h} title={s ? `${pct(s.engagement)} from ${s.posts} ${s.posts === 1 ? 'post' : 'posts'}` : 'No posts'} style={s && { background: `color-mix(in oklab, var(--accent) ${Math.round(6 + strength * 40)}%, var(--surface))` }}>{s ? rate(s.engagement) : ''}</td>;
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
