import { useState } from 'react';
import { RANGES } from '../services/filters.js';
import { isoToday, LEVELS, PLATFORMS, TYPES } from '../services/format.js';
import { Select } from './ui.jsx';

export default function Filters({ filters, children }) {
  const { params, range, set } = filters;
  const active = params.platform || params.type || params.level;
  const pickRange = (r) => set({ range: r, from: r === 'custom' ? params.from : '', to: r === 'custom' ? params.to : '' });
  return (
    <div className="filters">
      {children}
      <Select label="Date range" value={range} onChange={pickRange} options={RANGES} />
      {range === 'custom' && (
        <div className="dates">
          <DateInput key={`f${params.from}`} label="From" value={params.from} max={params.to} onCommit={(from) => set({ from })} />
          <span aria-hidden>to</span>
          <DateInput key={`t${params.to}`} label="To" value={params.to} min={params.from} max={isoToday()} onCommit={(to) => set({ to })} />
        </div>
      )}
      <Select label="Platform" all="All platforms" value={params.platform} onChange={(platform) => set({ platform })} options={PLATFORMS} />
      <Select label="Post type" all="All post types" value={params.type} onChange={(type) => set({ type })} options={TYPES} />
      <Select label="Engagement level" all="Any engagement" value={params.level} onChange={(level) => set({ level })} options={LEVELS} />
      {active && <button className="text-button" onClick={() => set({ platform: '', type: '', level: '' })}>Clear</button>}
    </div>
  );
}

// Typing a date passes through half-finished values, so only valid ones are applied.
function DateInput({ label, value, min, max, onCommit }) {
  const [draft, setDraft] = useState(value);
  const commit = (v) => { if (v && v !== value && v > '2000' && (!min || v >= min) && (!max || v <= max)) onCommit(v); };
  return (
    <input type="date" aria-label={label} value={draft} min={min} max={max}
      onChange={(e) => { setDraft(e.target.value); if (document.activeElement !== e.target) commit(e.target.value); }}
      onBlur={() => { commit(draft); if (!draft) setDraft(value); }}
      onKeyDown={(e) => e.key === 'Enter' && commit(draft)} />
  );
}
