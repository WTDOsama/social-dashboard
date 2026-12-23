import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Empty, LoadError, Message, Segmented, Select } from '../components/ui.jsx';
import { api, browserDemo, download } from '../services/api.js';
import { compact, longDate, pct, PLATFORMS, signed } from '../services/format.js';
import { useApi } from '../services/useApi.js';

const PERIODS = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' };
const COVERS = { daily: 'yesterday', weekly: 'the last 7 full days', monthly: 'the last 30 full days', yearly: 'the last 365 full days' };

export default function Reports() {
  const { data, error, reload } = useApi('/reports', 'report');
  const [period, setPeriod] = useState('weekly');
  const [platform, setPlatform] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(null);

  async function run(action) {
    setBusy(true); setFailed(null);
    try { await action(); } catch (e) { setFailed(e); }
    setBusy(false);
  }
  const create = () => run(async () => { await api('/reports', { method: 'POST', body: { period, platform: platform || undefined } }); await reload(); });

  return (
    <>
      <h1>Reports</h1>
      <div className="maker">
        <Segmented label="Period" value={period} onChange={setPeriod} options={PERIODS} />
        <Select label="Platform" all="All platforms" value={platform} onChange={setPlatform} options={PLATFORMS} />
        <button className="button primary" disabled={busy} onClick={create}>Create report</button>
        <p className="muted">Covers {COVERS[period]}, compared with the period before.</p>
      </div>
      <Message error={failed} />
      {error && !data && <LoadError error={error} retry={reload} />}
      {data?.reports.length === 0 && <Empty title="No reports yet"><p>Create one above, then download it.</p></Empty>}
      <ul className="reports">
        {data?.reports.map((r) => {
          const t = r.data.totals;
          return (
            <li key={r._id}>
              <div><h2>{PERIODS[r.period]} report</h2><p className="muted">{r.from === r.to ? longDate(r.to) : `${longDate(r.from)} to ${longDate(r.to)}`}<br />{r.platform ? PLATFORMS[r.platform] : 'All platforms'}</p></div>
              <dl>
                <div><dt>Reach</dt><dd>{compact(t.reach)}</dd></div>
                <div><dt>Impressions</dt><dd>{compact(t.impressions)}</dd></div>
                <div><dt>Engagement</dt><dd>{pct(t.engagement)}</dd></div>
                <div><dt>New followers</dt><dd>{signed(t.growth)}</dd></div>
              </dl>
              <div className="row">
                {(browserDemo.on() ? ['csv'] : ['pdf', 'csv']).map((f) => <button key={f} className="button" disabled={busy} aria-label={`Download ${PERIODS[r.period].toLowerCase()} report as ${f.toUpperCase()}`} onClick={() => run(() => download(`/reports/${r._id}/${f}`, `report.${f}`))}>{f.toUpperCase()}</button>)}
                <button className="icon-button" aria-label="Delete report" onClick={() => run(async () => { await api(`/reports/${r._id}`, { method: 'DELETE' }); await reload(); })}><Trash2 size={17} /></button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
