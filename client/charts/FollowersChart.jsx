import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { color, PlatformIcon, Segmented } from '../components/ui.jsx';
import { compact, num, PLATFORMS, shortDate, signed } from '../services/format.js';
import { axis, margin, Tip } from './common.jsx';

export default function FollowersChart({ data }) {
  const [mode, setMode] = useState('net');
  const { bucket } = data.range;
  const names = data.platforms.filter((p) => data.followers.some((h) => h.platforms[p.name])).map((p) => p.name);
  const rows = useMemo(() => data.followers.map(({ date, platforms }) => ({
    date, ...Object.fromEntries(Object.entries(platforms).map(([k, v]) => [k, v[mode]])),
  })), [data, mode]);
  const growth = Object.fromEntries(data.platforms.map((p) => [p.name, p.growth]));

  if (!names.length) return <p className="note chart-empty">No follower history in these dates. It is recorded from the day an account is connected.</p>;
  if (data.followers.filter((h) => Object.keys(h.platforms).length).length < 2 && data.range.from !== data.range.to) {
    return <p className="note chart-empty">Follower tracking has just started. The chart appears once there are two points to compare.</p>;
  }
  return (
    <>
      <div className="chart-bar">
        <ul className="legend">{names.map((n) => <li key={n}><PlatformIcon name={n} label /> <strong>{signed(growth[n])}</strong></li>)}</ul>
        <Segmented label="Show" value={mode} onChange={setMode} options={{ net: 'Gained', total: 'Total' }} />
      </div>
      <div className="chart">
        <ResponsiveContainer>
          <LineChart data={rows} margin={margin}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="date" {...axis} tickFormatter={(d) => shortDate(d, bucket)} minTickGap={36} />
            <YAxis {...axis} width={46} tickFormatter={compact} />
            {mode === 'net' && <ReferenceLine y={0} stroke="var(--muted)" />}
            <Tooltip content={<Tip bucket={bucket} format={mode === 'net' ? signed : num} />} isAnimationActive={false} />
            {names.map((n) => <Line key={n} dataKey={n} name={PLATFORMS[n]} type="monotone" stroke={color(n)} strokeWidth={2.25} dot={rows.filter((r) => n in r).length < 2} isAnimationActive={false} />)}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}
