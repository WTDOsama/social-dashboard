import { FileText, Link2, Play } from 'lucide-react';
import { useState } from 'react';

export default function PostThumb({ post }) {
  const [broken, setBroken] = useState(false);
  const Icon = { video: Play, link: Link2 }[post.type] || FileText;
  if (!post.imageUrl || broken) return <span className="thumb blank"><Icon size={18} aria-hidden /></span>;
  return (
    <span className="thumb">
      <img src={post.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      {post.type === 'video' && <Play size={14} fill="currentColor" aria-hidden />}
    </span>
  );
}
