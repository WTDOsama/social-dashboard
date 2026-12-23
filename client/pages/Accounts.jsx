import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Dialog, Empty, Field, LoadError, Message, PlatformIcon } from '../components/ui.jsx';
import { api } from '../services/api.js';
import { ago, num, PLATFORMS } from '../services/format.js';
import { useApi } from '../services/useApi.js';

export default function Accounts() {
  const { data, error, reload } = useApi('/accounts');
  const [form, setForm] = useState({ platform: 'bluesky', username: '' });
  const [busy, setBusy] = useState('');
  const [failed, setFailed] = useState(null);
  const [removing, setRemoving] = useState(null);

  async function run(name, action) {
    setBusy(name); setFailed(null);
    try { await action(); } catch (e) { setFailed({ at: name, error: e }); }
    await reload();
    setBusy('');
  }
  const connect = (e) => {
    e.preventDefault();
    run('connect', async () => { await api('/accounts', { method: 'POST', body: form }); setForm({ ...form, username: '' }); });
  };
  const live = form.platform === 'bluesky';

  return (
    <>
      <h1>Accounts</h1>
      <form className="connect" onSubmit={connect}>
        <Field label="Platform">{(id) => (
          <select id={id} value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}>
            {Object.entries(PLATFORMS).reverse().map(([k, v]) => <option key={k} value={k}>{v}{k === 'bluesky' ? '' : ' (sample data)'}</option>)}
          </select>
        )}</Field>
        <Field label="Username" placeholder={live ? 'name.bsky.social' : 'yourname'} autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
        <button className="button primary" disabled={!!busy}>{busy === 'connect' ? 'Connecting…' : 'Connect account'}</button>
        <p className="muted">{live ? 'Loads the real public profile and up to 300 recent posts. Follower history starts today.' : `${PLATFORMS[form.platform]} needs an approved developer app, so this account is filled with generated numbers.`}</p>
        {failed?.at === 'connect' && <Message error={failed.error} />}
      </form>

      {error && !data && <LoadError error={error} retry={reload} />}
      {data?.accounts.length === 0 && <Empty title="No accounts connected"><p>Try <strong>bsky.app</strong> to see real numbers.</p></Empty>}
      <ul className="accounts">
        {data?.accounts.map((a) => (
          <li key={a._id}>
            <PlatformIcon name={a.platform} />
            <div className="grow">
              <strong>@{a.username}</strong>
              <span className="muted">{PLATFORMS[a.platform]} · {a.source === 'live' ? 'Live data' : 'Sample data'}</span>
              {a.status === 'error' && <span className="warn">{a.lastError}</span>}
              {failed?.at === a._id && a.status !== 'error' && <Message error={failed.error} />}
            </div>
            <dl><div><dt>Followers</dt><dd>{num(a.followers)}</dd></div><div><dt>Following</dt><dd>{num(a.following)}</dd></div><div><dt>Synced</dt><dd>{a.lastSyncedAt ? ago(a.lastSyncedAt) : 'Never'}</dd></div></dl>
            <div className="row">
              <button className="button" disabled={!!busy} onClick={() => run(a._id, () => api(`/accounts/${a._id}/sync`, { method: 'POST' }))} aria-label={`Sync @${a.username} on ${PLATFORMS[a.platform]}`}><RefreshCw size={15} className={busy === a._id ? 'spin' : ''} aria-hidden />Sync</button>
              <button className="text-button danger" disabled={!!busy} onClick={() => setRemoving(a)} aria-label={`Disconnect @${a.username} on ${PLATFORMS[a.platform]}`}>Disconnect</button>
            </div>
          </li>
        ))}
      </ul>
      {removing && (
        <Dialog title={`Disconnect @${removing.username}?`} onClose={() => setRemoving(null)}>
          <p>Its posts and follower history will be deleted from this dashboard. Saved reports stay.</p>
          <div className="row end">
            <button className="button" onClick={() => setRemoving(null)}>Keep account</button>
            <button className="button destructive" onClick={() => { const { _id } = removing; setRemoving(null); run(_id, () => api(`/accounts/${_id}`, { method: 'DELETE' })); }}>Disconnect</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
