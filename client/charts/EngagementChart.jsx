import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { color, PlatformIcon } from '../components/ui.jsx';
import { pct, shortDate, TYPES } from '../services/format.js';
import { axis, margin, Tip } from './common.jsx';

export default function EngagementChart({ data }) {
  const { bucket } = data.range;
  const platforms = data.platforms.filter((p) => p.engagement !== null).sort((a, b) => b.engagement - a.engagement);
  const max = Math.max(...platforms.map((p) => p.engagement), ...data.types.map((t) => t.engagement), 0.1);
  const Row = ({ label, value, fill }) => (
    <li><span>{label}</span><i><b style={{ width: `${(value / max) * 100}%`, background: fill }} /></i><strong>{pct(value)}</strong></li>
  );
  return (
    <div className="engagement">
      <div className="chart">
        <ResponsiveContainer>
          <LineChart data={data.series} margin={margin}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="date" {...axis} tickFormatter={(d) => shortDate(d, bucket)} minTickGap={36} />
            <YAxis {...axis} width={52} tickFormatter={(v) => `${Number(v.toFixed(3))}%`} />
            <Tooltip content={<Tip bucket={bucket} format={pct} />} isAnimationActive={false} />
            <Line dataKey="engagement" name="Engagement" type="linear" stroke="var(--accent)" strokeWidth={2.25} connectNulls dot={{ r: 2.5, fill: 'var(--accent)' }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="bars">
        <h3>By platform</h3>
        <ul>{platforms.map((p) => <Row key={p.name} label={<PlatformIcon name={p.name} label />} value={p.engagement} fill={color(p.name)} />)}</ul>
        <h3>By post type</h3>
        <ul>{data.types.map((t) => <Row key={t.name} label={TYPES[t.name]} value={t.engagement} fill="var(--accent)" />)}</ul>
      </div>
    </div>
  );
}
