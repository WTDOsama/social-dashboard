import { Bell, FileCheck, MessageCircle, TriangleAlert, UserPlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import { ago } from '../services/format.js';
import { useApi } from '../services/useApi.js';

const ICONS = { followers: UserPlus, comments: MessageCircle, report: FileCheck, account: TriangleAlert };

export default function Notifications() {
  const { data, error, reload } = useApi('/notifications', 'notification');
  const [open, setOpen] = useState(false);
  const box = useRef();
  const unread = data?.unread || 0;

  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { setOpen(false); box.current.querySelector('button').focus(); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const markRead = () => api('/notifications/read', { method: 'POST' }).then(reload).catch(() => {});

  return (
    <div ref={box}>
      <button className="icon-button" aria-expanded={open} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} onClick={() => setOpen(!open)}>
        <Bell size={20} />{unread > 0 && <span className="badge">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="popover" role="region" aria-label="Notifications">
          <header><h2>Notifications</h2>{unread > 0 && <button className="text-button" onClick={markRead}>Mark all read</button>}</header>
          {error && !data && <p className="note">{error.message}</p>}
          {data?.notifications.length === 0 && <p className="note">Nothing yet. New followers, comments, finished reports and sync problems show up here.</p>}
          <ul>
            {data?.notifications.map((n) => {
              const Icon = ICONS[n.type];
              return (
                <li key={n._id}>
                  <Link to={n.link || '/'} onClick={() => setOpen(false)} className={n.read ? '' : 'unread'}>
                    <Icon size={17} aria-hidden className={n.type === 'account' ? 'warn' : ''} />
                    <span>{n.message}<small>{ago(n.updatedAt)}</small></span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
