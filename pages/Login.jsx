import { useEffect, useState } from 'react';
import { Field, Message } from '../components/ui.jsx';
import { api, canRunInBrowser } from '../services/api.js';
import { useAuth } from '../services/auth.jsx';

export default function Login() {
  const { login, register, openBrowserDemo } = useAuth();
  const [joining, setJoining] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState(null);
  const [noServer, setNoServer] = useState(false);
  // A static host answers with a web page or an error instead of our JSON.
  useEffect(() => { api('/config').then((c) => setDemo(c.demo)).catch(() => setNoServer(canRunInBrowser)); }, []);

  const bind = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }), required: true });
  async function run(action) {
    setBusy(true); setError(null);
    try { await action(); } catch (e) { setError(e); setBusy(false); }
  }
  const submit = (e) => { e.preventDefault(); run(() => (joining ? register(form) : login({ email: form.email, password: form.password }))); };

  if (noServer) {
    return (
      <Page title="Try the dashboard">
        <p>The demo runs in your browser with sample data. No account or password needed.</p>
        <Message error={error} />
        <button className="button primary" disabled={busy} onClick={() => run(openBrowserDemo)}>{busy ? 'Opening…' : 'Open the demo'}</button>
      </Page>
    );
  }
  return (
    <Page title={joining ? 'Create your account' : 'Log in'}>
        <form className="stack" onSubmit={submit}>
          {joining && <Field label="Name" autoComplete="name" maxLength={80} {...bind('name')} />}
          <Field label="Email" type="email" autoComplete="email" {...bind('email')} />
          <Field label="Password" type="password" autoComplete={joining ? 'new-password' : 'current-password'} minLength={joining ? 8 : undefined} hint={joining ? 'At least 8 characters' : undefined} {...bind('password')} />
          <Message error={error} />
          <button className="button primary" disabled={busy}>{joining ? 'Create account' : 'Log in'}</button>
        </form>
        {demo && <button className="button" disabled={busy} onClick={() => run(() => login(demo))}>Open the demo account</button>}
        <p className="muted">
          {joining ? 'Already have an account? ' : 'New here? '}
          <button className="text-button" onClick={() => { setJoining(!joining); setError(null); }}>{joining ? 'Log in' : 'Create an account'}</button>
        </p>
    </Page>
  );
}

function Page({ title, children }) {
  return (
    <div className="login">
      <main>
        <div className="brand"><img src="/icon.svg" alt="" width="28" height="28" />Social Dashboard</div>
        <h1>{title}</h1>
        {children}
      </main>
      <div className="login-art" aria-hidden>
        <p>Every account.<br />One set of numbers.</p>
        <svg viewBox="0 0 600 260" preserveAspectRatio="none">
          <path d="M0 226C70 222 92 190 150 186S240 150 300 128 400 104 450 70 540 40 600 12" stroke="var(--art-1)" />
          <path d="M0 236C80 232 120 214 180 206S280 190 330 164 430 150 490 128 560 108 600 92" stroke="var(--art-2)" />
          <path d="M0 244C90 242 150 232 220 228S340 214 400 202 520 184 600 168" stroke="var(--art-3)" />
        </svg>
      </div>
    </div>
  );
}
