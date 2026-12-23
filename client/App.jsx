import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Shell from './components/Shell.jsx';
import Login from './pages/Login.jsx';
import { useAuth } from './services/auth.jsx';

const Overview = lazy(() => import('./pages/Overview.jsx'));
const Posts = lazy(() => import('./pages/Posts.jsx'));
const Reports = lazy(() => import('./pages/Reports.jsx'));
const Accounts = lazy(() => import('./pages/Accounts.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));

export default function App() {
  const { user, ready } = useAuth();
  if (!ready) return <div className="boot" aria-busy="true" />;
  if (!user) return <Login />;
  return (
    <Shell>
      <Suspense fallback={<div className="skeleton tall" />}>
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/posts" element={<Posts />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/accounts" element={<Accounts />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Shell>
  );
}
