import { ArrowDown, ArrowUp } from 'lucide-react';
import { useState } from 'react';
import { Dialog, Message } from './ui.jsx';

export default function Customize({ widgets, names, defaults, onSave, onClose }) {
  const [list, setList] = useState(widgets);
  const [error, setError] = useState(null);
  const move = (i, by) => setList((l) => { const n = [...l]; [n[i], n[i + by]] = [n[i + by], n[i]]; return n; });
  const toggle = (i) => setList((l) => l.map((w, j) => (j === i ? { ...w, visible: !w.visible } : w)));
  const save = () => onSave(list).then(onClose, setError);
  return (
    <Dialog title="Customize dashboard" onClose={onClose}>
      <ol className="customize">
        {list.map((w, i) => (
          <li key={w.id}>
            <label><input type="checkbox" checked={w.visible} onChange={() => toggle(i)} />{names[w.id]}</label>
            <button className="icon-button small" disabled={i === 0} aria-label={`Move ${names[w.id]} up`} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
            <button className="icon-button small" disabled={i === list.length - 1} aria-label={`Move ${names[w.id]} down`} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
          </li>
        ))}
      </ol>
      <Message error={error} />
      <div className="between"><button className="text-button" onClick={() => setList(defaults)}>Reset to default</button><button className="button primary" onClick={save}>Save layout</button></div>
    </Dialog>
  );
}
