import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, browserDemo, token } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!token.get() && !browserDemo.on());

  useEffect(() => {
    if (token.get() || browserDemo.on()) api('/auth/me').then((r) => setUser(r.user)).catch(() => {}).finally(() => setReady(true));
    const end = () => { token.set(null); setUser(null); };
    window.addEventListener('session-ended', end);
    return () => window.removeEventListener('session-ended', end);
  }, []);

  const value = useMemo(() => {
    const start = (r) => { token.set(r.token); setUser(r.user); };
    return {
      user, ready,
      login: async (body) => start(await api('/auth/login', { method: 'POST', body })),
      register: async (body) => start(await api('/auth/register', { method: 'POST', body })),
      openBrowserDemo: async () => { browserDemo.set(true); setUser((await api('/auth/me')).user); },
      logout: () => { token.set(null); browserDemo.set(false); setUser(null); navigate('/'); },
      update: async (body) => setUser((await api('/auth/me', { method: 'PUT', body })).user),
      changePassword: async (body) => start(await api('/auth/password', { method: 'PUT', body })),
    };
  }, [user, ready, navigate]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
