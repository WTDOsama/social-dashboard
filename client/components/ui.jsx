import { X as Close } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { FaBluesky, FaInstagram, FaTiktok, FaXTwitter, FaYoutube } from 'react-icons/fa6';
import { PLATFORMS } from '../services/format.js';

const ICONS = { instagram: FaInstagram, tiktok: FaTiktok, youtube: FaYoutube, x: FaXTwitter, bluesky: FaBluesky };
export const color = (platform) => `var(--${platform})`;

export function PlatformIcon({ name, label = false }) {
  const Icon = ICONS[name];
  return (
    <span className="platform">
      <Icon color={color(name)} aria-label={label ? undefined : PLATFORMS[name]} aria-hidden={label || undefined} role={label ? undefined : 'img'} />
      {label && PLATFORMS[name]}
    </span>
  );
}

export function Panel({ title, action, size = '', children, note }) {
  const id = useId();
  return (
    <section className={`panel ${size}`} aria-labelledby={id}>
      <header><h2 id={id}>{title}</h2>{action}</header>
      {children}
      {note && <p className="note">{note}</p>}
    </section>
  );
}

export function Field({ label, hint, children, ...props }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children ? children(id) : <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...props} />}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}

export function Select({ label, value, onChange, options, all }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} data-active={all && value ? '' : undefined}>
      {all && <option value="">{all}</option>}
      {Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
    </select>
  );
}

export const Message = ({ error, children }) => (error || children) && <p className={error ? 'message error' : 'message'} role={error ? 'alert' : 'status'}>{error?.message || children}</p>;

export function Empty({ title, children }) {
  return <div className="empty"><h3>{title}</h3>{children}</div>;
}

export function LoadError({ error, retry }) {
  return <Empty title="This didn’t load"><p>{error.message}</p><button className="button" onClick={retry}>Try again</button></Empty>;
}

export function Dialog({ title, onClose, children }) {
  const ref = useRef();
  const id = useId();
  useEffect(() => { ref.current.showModal(); }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="dialog-body">
        <header><h2 id={id}>{title}</h2><button className="icon-button" aria-label="Close" onClick={() => ref.current.close()}><Close size={18} /></button></header>
        {children}
      </div>
    </dialog>
  );
}

export function Segmented({ label, value, onChange, options }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {Object.entries(options).map(([k, v]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>{v}</button>)}
    </div>
  );
}
