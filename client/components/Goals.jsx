import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '../services/api.js';
import { addDays, isoToday, longDate, num } from '../services/format.js';
import { useApi } from '../services/useApi.js';
import { Dialog, Field, Message, Panel } from './ui.jsx';

const METRICS = { followers: 'Total followers', likes: 'Likes from today', comments: 'Comments from today', posts: 'Posts from today' };
const NOUN = { followers: 'followers', likes: 'likes', comments: 'comments', posts: 'posts' };

export default function Goals({ size }) {
  const { data, error, reload } = useApi('/goals');
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState(null);
  const remove = (g) => api(`/goals/${g._id}`, { method: 'DELETE' }).then(reload, setFailed);

  return (
    <Panel title="Goals" size={size} action={<button className="text-button" onClick={() => setAdding(true)}>Add goal</button>}>
      <Message error={failed || (!data && error)} />
      {data?.goals.length === 0 && <p className="note">Set a target and a date, and progress is tracked here.</p>}
      <ul className="goals">
        {data?.goals.map((g) => {
          const days = Math.round((Date.parse(g.deadline) - Date.parse(isoToday())) / 86400000);
          const status = g.progress >= 1 ? 'Reached' : days < 0 ? `Ended ${longDate(g.deadline)}` : days === 0 ? 'Ends today' : `${days} ${days === 1 ? 'day' : 'days'} left`;
          return (
            <li key={g._id}>
              <div className="between"><strong>{num(g.target)} {NOUN[g.metric]}</strong><button className="icon-button small" aria-label={`Delete goal: ${num(g.target)} ${NOUN[g.metric]}`} onClick={() => remove(g)}><Trash2 size={15} /></button></div>
              <progress value={g.progress} aria-label="Progress" />
              <div className="between muted"><span>{num(g.current)} now</span><span>{status}</span></div>
            </li>
          );
        })}
      </ul>
      {adding && <Dialog title="Add goal" onClose={() => setAdding(false)}><GoalForm done={() => { setAdding(false); reload(); }} /></Dialog>}
    </Panel>
  );
}

function GoalForm({ done }) {
  const [form, setForm] = useState({ metric: 'followers', target: '', deadline: addDays(isoToday(), 30) });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const bind = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) });
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError(null);
    try { await api('/goals', { method: 'POST', body: form }); done(); } catch (err) { setError(err); setBusy(false); }
  }
  return (
    <form className="stack" onSubmit={submit}>
      <Field label="Track">{(id) => <select id={id} {...bind('metric')}>{Object.entries(METRICS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>
      <Field label="Target" type="number" min="1" step="1" inputMode="numeric" required autoFocus {...bind('target')} />
      <Field label="Reach it by" type="date" min={addDays(isoToday(), 1)} required {...bind('deadline')} />
      <Message error={error} />
      <button className="button primary" disabled={busy}>Add goal</button>
    </form>
  );
}
