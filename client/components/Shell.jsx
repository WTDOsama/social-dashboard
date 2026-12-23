import { ChartLine, FileText, Images, Link2, LogOut, Settings } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../services/auth.jsx';
import { useLiveConnection } from '../services/live.js';
import Notifications from './Notifications.jsx';

const LINKS = [['/', 'Overview', ChartLine], ['/posts', 'Posts', Images], ['/reports', 'Reports', FileText], ['/accounts', 'Accounts', Link2], ['/settings', 'Settings', Settings]];

export default function Shell({ children }) {
  const { user, logout } = useAuth();
  const { search, pathname } = useLocation();
  useLiveConnection();
  // Overview and Posts share filters, so carry them across. Sorting, search and page stay behind.
  const kept = new URLSearchParams(search);
  for (const k of ['page', 'sort', 'dir', 'q', 'hashtag']) kept.delete(k);
  const to = (path) => (['/', '/posts'].includes(path) && ['/', '/posts'].includes(pathname) ? { pathname: path, search: kept.toString() } : path);

  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <aside>
        <div className="brand"><img src="/icon.svg" alt="" width="26" height="26" />Social Dashboard</div>
        <nav aria-label="Main">
          {LINKS.map(([path, label, Icon]) => <NavLink key={path} to={to(path)} end><Icon size={19} aria-hidden />{label}</NavLink>)}
        </nav>
        <div className="who">
          <div><strong>{user.name}</strong><span>{user.email}</span></div>
          <button className="icon-button" onClick={logout} aria-label="Log out" title="Log out"><LogOut size={18} /></button>
        </div>
      </aside>
      <div className="bell"><Notifications /></div>
      <main id="main" tabIndex={-1}>{children}</main>
    </div>
  );
}
