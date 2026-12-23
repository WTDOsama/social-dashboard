import { useState } from 'react';
import { Field, Message, Segmented } from '../components/ui.jsx';
import { useAuth } from '../services/auth.jsx';
import { useTheme } from '../services/theme.js';

function useForm(initial, save, success) {
  const [form, setForm] = useState(initial);
  const [status, setStatus] = useState({});
  return {
    status,
    bind: (k) => ({ value: form[k], required: true, onChange: (e) => { setForm({ ...form, [k]: e.target.value }); setStatus({}); } }),
    submit: async (e) => {
      e.preventDefault();
      setStatus({ busy: true });
      try { await save(form); setStatus({ done: success }); if ('password' in form) setForm(initial); } catch (error) { setStatus({ error }); }
    },
  };
}

export default function Settings() {
  const { user, update, changePassword, logout } = useAuth();
  const [theme, setTheme] = useTheme();
  const profile = useForm({ name: user.name, email: user.email }, update, 'Profile saved.');
  const password = useForm({ current: '', password: '' }, changePassword, 'Password changed. Other devices have been logged out.');

  return (
    <div className="settings">
      <h1>Settings</h1>
      <section><h2>Profile</h2>
        <form className="stack" onSubmit={profile.submit}>
          <Field label="Name" autoComplete="name" maxLength={80} {...profile.bind('name')} />
          <Field label="Email" type="email" autoComplete="email" disabled={user.demo} {...profile.bind('email')} />
          <Message error={profile.status.error}>{profile.status.done}</Message>
          <button className="button primary" disabled={profile.status.busy}>Save profile</button>
        </form>
      </section>
      <section><h2>Appearance</h2><Segmented label="Appearance" value={theme} onChange={setTheme} options={{ system: 'System', light: 'Light', dark: 'Dark' }} /></section>
      <section><h2>Password</h2>
        {user.demo ? <p className="muted">The demo account’s password can’t be changed.</p> : (
          <form className="stack" onSubmit={password.submit}>
            <Field label="Current password" type="password" autoComplete="current-password" {...password.bind('current')} />
            <Field label="New password" type="password" autoComplete="new-password" minLength={8} hint="At least 8 characters" {...password.bind('password')} />
            <Message error={password.status.error}>{password.status.done}</Message>
            <button className="button" disabled={password.status.busy}>Change password</button>
          </form>
        )}
      </section>
      <section><h2>Session</h2><button className="button" onClick={logout}>Log out</button></section>
    </div>
  );
}
