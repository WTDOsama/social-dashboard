import { ArrowDown, ArrowUp, Download, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import Filters from '../components/Filters.jsx';
import PostThumb from '../components/PostThumb.jsx';
import { Empty, LoadError, Message, PlatformIcon, Select } from '../components/ui.jsx';
import { download } from '../services/api.js';
import { useFilters } from '../services/filters.js';
import { longDate, num, pct, query, TYPES } from '../services/format.js';
import { useApi } from '../services/useApi.js';

const SORTS = { publishedAt: 'Published', likes: 'Likes', comments: 'Comments', shares: 'Shares', engagementRate: 'Engagement' };

export default function Posts() {
  const filters = useFilters('90');
  const { get, set } = filters;
  const sort = SORTS[get('sort')] ? get('sort') : 'publishedAt';
  const dir = get('dir') === 'asc' ? 'asc' : 'desc';
  const params = { ...filters.params, q: get('q'), hashtag: get('hashtag'), sort, dir };
  const { data, error, loading, reload } = useApi(`/posts?${query({ ...params, page: get('page') })}`);
  const [failed, setFailed] = useState(null);

  // Typing updates the URL after a short pause.
  const [text, setText] = useState(get('q'));
  useEffect(() => {
    if (text === get('q')) return;
    const t = setTimeout(() => set({ q: text }), 300);
    return () => clearTimeout(t);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  // A live change or filter can leave us past the last page.
  useEffect(() => { if (data && data.page > data.pages) set({ page: String(data.pages) }); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const sortBy = (k) => set({ sort: k, dir: sort === k && dir === 'desc' ? 'asc' : 'desc' });
  const goTo = (page) => { set({ page: String(page) }); window.scrollTo(0, 0); };
  const save = () => { setFailed(null); download(`/posts/export?${query(params)}`, 'posts.csv').catch(setFailed); };

  return (
    <>
      <div className="page-head"><h1>Posts</h1><button className="button" onClick={save} disabled={!data?.total}><Download size={16} aria-hidden />Export CSV</button></div>
      <Filters filters={filters}>
        <input type="search" aria-label="Search captions" placeholder="Search captions" value={text} onChange={(e) => setText(e.target.value)} />
      </Filters>
      <Message error={failed} />
      {get('hashtag') && <button className="chip" onClick={() => set({ hashtag: '' })} aria-label={`Remove filter #${get('hashtag')}`}>#{get('hashtag')}<X size={14} aria-hidden /></button>}
      <div className="mobile-sort"><Select label="Sort by" value={sort} onChange={(k) => set({ sort: k, dir: 'desc' })} options={Object.fromEntries(Object.entries(SORTS).map(([k, v]) => [k, `Sort by ${v.toLowerCase()}`]))} /></div>

      {error && !data && <LoadError error={error} retry={reload} />}
      {error && data && <Message error={error} />}
      {!data && !error && <div className="skeleton tall" />}
      {data?.total === 0 && <Empty title="No posts found"><p>Try a longer date range or fewer filters.</p></Empty>}
      {data?.total > 0 && (
        <div className={loading ? 'refreshing' : ''} aria-busy={loading}>
          <table className="posts">
            <thead>
              <tr>
                <th scope="col">Post</th>
                {Object.entries(SORTS).map(([k, label]) => (
                  <th key={k} scope="col" aria-sort={sort === k ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                    <button onClick={() => sortBy(k)}>{label}{sort === k && (dir === 'asc' ? <ArrowUp size={14} aria-hidden /> : <ArrowDown size={14} aria-hidden />)}</button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.posts.map((p) => (
                <tr key={p._id}>
                  <td>
                    <div className="post">
                      <PostThumb post={p} />
                      <div>
                        <p dir="auto">{p.permalink ? <a href={p.permalink} target="_blank" rel="noreferrer">{p.caption || 'View post'}</a> : p.caption}</p>
                        <span className="muted"><PlatformIcon name={p.platform} /> @{p.account?.username} · {TYPES[p.type]}{p.views != null && ` · ${num(p.views)} views`}</span>
                      </div>
                    </div>
                  </td>
                  <td data-label="Published">{longDate(p.publishedAt)}</td>
                  <td data-label="Likes">{num(p.likes)}</td>
                  <td data-label="Comments">{num(p.comments)}</td>
                  <td data-label="Shares">{num(p.shares)}</td>
                  <td data-label="Engagement">{pct(p.engagementRate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <nav className="pager" aria-label="Pages">
            <button className="button" disabled={data.page <= 1} onClick={() => goTo(data.page - 1)}>Previous</button>
            <span>Page {data.page} of {data.pages}, {num(data.total)} posts</span>
            <button className="button" disabled={data.page >= data.pages} onClick={() => goTo(data.page + 1)}>Next</button>
          </nav>
        </div>
      )}
    </>
  );
}
