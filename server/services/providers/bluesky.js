import { getJson, ProviderError } from '../http.js';

// Real data. Bluesky's public AppView needs no key for public profiles.
const API = 'https://public.api.bsky.app/xrpc';
const MAX_PAGES = 3; // up to 300 recent posts

const thumbOf = (e) => e?.images?.[0]?.thumb || e?.thumbnail || e?.external?.thumb || (e?.media && thumbOf(e.media)) || null;

function typeOf(e) {
  const kind = e?.$type || '';
  if (kind.includes('recordWithMedia')) return typeOf(e.media);
  if (kind.includes('images')) return e.images.length > 1 ? 'carousel' : 'image';
  if (kind.includes('video')) return 'video';
  if (kind.includes('external')) return 'link';
  return 'text';
}

export function mapPost(post, handle, followers) {
  const text = post.record?.text || '';
  return {
    externalId: post.uri,
    type: typeOf(post.embed),
    caption: text,
    hashtags: [...new Set((text.match(/#[\p{L}\p{N}_]+/gu) || []).map((t) => t.slice(1).toLowerCase()))],
    imageUrl: thumbOf(post.embed),
    permalink: `https://bsky.app/profile/${handle}/post/${post.uri.split('/').pop()}`,
    publishedAt: new Date(post.indexedAt),
    likes: post.likeCount || 0,
    comments: post.replyCount || 0,
    shares: (post.repostCount || 0) + (post.quoteCount || 0),
    reach: null,
    impressions: null,
    followersAtPost: followers, // the API has no history, so today's count is the best available
  };
}

export default {
  source: 'live',
  normalize(username) {
    let handle = username.trim().replace(/^@/, '').toLowerCase();
    if (!handle.includes('.')) handle += '.bsky.social';
    if (!/^([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/.test(handle)) throw new ProviderError('That is not a valid Bluesky handle. Example: name.bsky.social', 400);
    return handle;
  },
  async fetch({ username, today }) {
    const actor = encodeURIComponent(username);
    let profile;
    try {
      profile = await getJson(`${API}/app.bsky.actor.getProfile?actor=${actor}`);
    } catch (e) {
      if (e.status === 404) throw new ProviderError(`No public Bluesky profile found for ${username}.`, 404);
      throw e;
    }
    const posts = [];
    let cursor = '';
    for (let page = 0; page < MAX_PAGES; page++) {
      const feed = await getJson(`${API}/app.bsky.feed.getAuthorFeed?actor=${actor}&limit=100&filter=posts_no_replies${cursor && `&cursor=${encodeURIComponent(cursor)}`}`);
      for (const { post } of feed.feed) {
        if (post.author.did === profile.did) posts.push(mapPost(post, profile.handle, profile.followersCount)); // skips reposts
      }
      cursor = feed.cursor;
      if (!cursor) break;
    }
    return {
      displayName: profile.displayName || profile.handle,
      followers: profile.followersCount,
      following: profile.followsCount,
      snapshots: [{ date: today, followers: profile.followersCount, following: profile.followsCount }],
      posts,
    };
  },
};
