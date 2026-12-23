import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { compact, num, shortDate } from '../services/format.js';
import { axis, margin, Tip } from './common.jsx';

export default function TrendChart({ data, metric, name }) {
  const { bucket } = data.range;
  return (
    <div className="chart short">
      <ResponsiveContainer>
        <BarChart data={data.series} margin={margin} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="date" {...axis} tickFormatter={(d) => shortDate(d, bucket)} minTickGap={36} />
          <YAxis {...axis} width={46} tickFormatter={compact} allowDecimals={false} />
          <Tooltip content={<Tip bucket={bucket} format={num} />} cursor={{ fill: 'var(--hover)' }} isAnimationActive={false} />
          <Bar dataKey={metric} name={name} fill="var(--accent)" radius={[3, 3, 0, 0]} maxBarSize={36} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
