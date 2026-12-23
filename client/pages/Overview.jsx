import { SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import BestTimes from '../charts/BestTimes.jsx';
import EngagementChart from '../charts/EngagementChart.jsx';
import FollowersChart from '../charts/FollowersChart.jsx';
import TrendChart from '../charts/TrendChart.jsx';
import Customize from '../components/Customize.jsx';
import Filters from '../components/Filters.jsx';
import Goals from '../components/Goals.jsx';
import PostThumb from '../components/PostThumb.jsx';
import { Empty, LoadError, Panel, PlatformIcon } from '../components/ui.jsx';
import { useAuth } from '../services/auth.jsx';
import { useFilters } from '../services/filters.js';
import { num, longDate, pct, query, signed } from '../services/format.js';
import { useApi } from '../services/useApi.js';

const WIDGETS = {
  followers: 'Follower growth', goals: 'Goals', likes: 'Likes', comments: 'Comments', engagement: 'Engagement rate',
  insights: 'What’s working', times: 'Best times to post', hashtags: 'Hashtags', recent: 'Recent posts',
};
const DEFAULTS = Object.keys(WIDGETS).map((id) => ({ id, visible: true }));

/** The saved layout, minus widgets that no longer exist, plus any added since. */
function layoutOf(saved = []) {
  const known = saved.filter((w) => WIDGETS[w.id]);
  return [...known, ...DEFAULTS.filter((d) => !known.some((w) => w.id === d.id))];
}

export default function Overview() {
  const { user, update } = useAuth();
  const filters = useFilters();
  const search = query(filters.params);
  const { data, error, loading, reload } = useApi(`/analytics/overview?${search}`);
  const accounts = useApi('/accounts');
  const recent = useApi(`/posts?${search}&limit=5`);
  const [customizing, setCustomizing] = useState(false);
  const layout = useMemo(() => layoutOf(user.widgets), [user.widgets]);

  if (accounts.data?.accounts.length === 0) {
    return (
      <>
        <h1>Overview</h1>
        <Empty title="Connect an account to begin">
          <p>Bluesky works right away with any public profile. The other platforms use sample data for now.</p>
          <Link className="button primary" to="/accounts">Connect an account</Link>
        </Empty>
      </>
    );
  }

  const samples = accounts.data?.accounts.filter((a) => a.source === 'sample' && (!filters.params.platform || a.platform === filters.params.platform)).length;
  const postFilter = filters.params.type || filters.params.level;
  const noPosts = data && data.totals.posts === 0;
  const quiet = <p className="note chart-empty">No posts match these filters.</p>;

  const render = {
    followers: () => <Panel key="followers" title={WIDGETS.followers} size="wide" note={postFilter && 'Followers aren’t affected by the post type or engagement filters.'}><FollowersChart data={data} /></Panel>,
    goals: () => <Goals key="goals" size="narrow" />,
    likes: () => <Panel key="likes" title="Likes by publish date" size="half">{noPosts ? quiet : <TrendChart data={data} metric="likes" name="Likes" />}</Panel>,
    comments: () => <Panel key="comments" title="Comments by publish date" size="half">{noPosts ? quiet : <TrendChart data={data} metric="comments" name="Comments" />}</Panel>,
    engagement: () => <Panel key="engagement" title={WIDGETS.engagement} size="wide" note="Likes, comments and shares per post, as a share of followers.">{noPosts ? quiet : <EngagementChart data={data} />}</Panel>,
    insights: () => (
      <Panel key="insights" title={WIDGETS.insights} size="narrow">
        {data.insights.length === 0 && <p className="note">Nothing stands out yet. Try a longer date range.</p>}
        <ul className="insights">
          {data.insights.map((i) => <li key={i.title}><strong>{i.title}</strong><span>{pct(i.rate)} engagement, {i.lift}% above your average. Based on {i.posts} posts.</span></li>)}
        </ul>
      </Panel>
    ),
    times: () => <Panel key="times" title={WIDGETS.times} size="half" note="Average engagement rate in percent, by publish time in UTC.">{noPosts ? quiet : <BestTimes slots={data.slots} />}</Panel>,
    hashtags: () => (
      <Panel key="hashtags" title={WIDGETS.hashtags} size="half">
        {data.hashtags.length === 0 ? <p className="note chart-empty">No hashtags in these posts.</p> : (
          <table className="data"><thead><tr><th scope="col">Tag</th><th scope="col">Posts</th><th scope="col">Likes</th><th scope="col">Engagement</th></tr></thead>
            <tbody>{data.hashtags.slice(0, 8).map((h) => (
              <tr key={h.name}><th scope="row"><Link to={`/posts?${query({ ...rangeParams(filters), hashtag: h.name })}`}>#{h.name}</Link></th><td>{num(h.posts)}</td><td>{num(h.likes)}</td><td>{pct(h.engagement)}</td></tr>
            ))}</tbody></table>
        )}
      </Panel>
    ),
    recent: () => (
      <Panel key="recent" title={WIDGETS.recent} size="full" action={<Link to={`/posts?${query(rangeParams(filters))}`}>All posts</Link>}>
        {noPosts ? quiet : (
          <ul className="recent">{recent.data?.posts.map((p) => (
            <li key={p._id}>
              <PostThumb post={p} />
              <div><p dir="auto">{p.caption || 'No caption'}</p><span className="muted"><PlatformIcon name={p.platform} /> {longDate(p.publishedAt)}</span></div>
              <dl><div><dt>Likes</dt><dd>{num(p.likes)}</dd></div><div><dt>Comments</dt><dd>{num(p.comments)}</dd></div><div><dt>Shares</dt><dd>{num(p.shares)}</dd></div></dl>
            </li>
          ))}</ul>
        )}
      </Panel>
    ),
  };

  return (
    <>
      <div className="page-head"><h1>Overview</h1><button className="button" onClick={() => setCustomizing(true)}><SlidersHorizontal size={16} aria-hidden />Customize</button></div>
      <Filters filters={filters} />
      {samples > 0 && <p className="sample-note">Includes sample data from {samples} {samples === 1 ? 'account' : 'accounts'}. <Link to="/accounts">Manage accounts</Link></p>}
      {error && !data && <LoadError error={error} retry={reload} />}
      {error && data && <p className="message error" role="alert">{error.message}</p>}
      {!data && !error && <><div className="skeleton" /><div className="skeleton tall" /></>}
      {data && (
        <div className={loading ? 'refreshing' : ''} aria-busy={loading}>
          <Totals data={data} />
          <div className="widgets">{layout.filter((w) => w.visible).map((w) => render[w.id]())}</div>
        </div>
      )}
      {customizing && <Customize widgets={layout} names={WIDGETS} defaults={DEFAULTS} onSave={(widgets) => update({ widgets })} onClose={() => setCustomizing(false)} />}
    </>
  );
}

const rangeParams = ({ get }) => Object.fromEntries(['range', 'from', 'to', 'platform', 'type', 'level'].map((k) => [k, get(k)]));

function Totals({ data: { totals: t, previous: p } }) {
  const change = (k) => (p?.[k] ? Math.round((t[k] / p[k] - 1) * 100) : null);
  const cards = [
    ['Followers', num(t.followers), t.growth, t.growth === null ? null : `${signed(t.growth)} in this period`],
    ['Likes', num(t.likes), change('likes')],
    ['Comments', num(t.comments), change('comments')],
    ['Engagement rate', pct(t.engagement), t.engagement === null ? null : change('engagement')],
    ['Posts', num(t.posts), change('posts')],
  ];
  return (
    <dl className="totals">
      {cards.map(([label, value, d, text]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
          <dd className={`delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}`}>{text || (d === null ? 'No earlier data' : d === 0 ? 'Same as previous period' : `${signed(d)}% vs previous period`)}</dd>
        </div>
      ))}
    </dl>
  );
}
