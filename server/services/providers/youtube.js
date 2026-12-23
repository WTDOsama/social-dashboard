import { getJson, ProviderError } from '../http.js';

// Real data, using a YouTube Data API key. One sync costs at most 13 of the 10,000 free daily units.
const API = 'https://www.googleapis.com/youtube/v3';
const MAX_PAGES = 6; // up to 300 recent videos
const isId = (s) => /^UC[\w-]{22}$/.test(s);
const count = (v) => (v === undefined ? 0 : Number(v));

function explain(e) {
  const reasons = JSON.stringify(e.body || '');
  if (/quotaExceeded|dailyLimitExceeded|rateLimitExceeded/.test(reasons)) return new ProviderError('YouTube’s free daily limit is used up. Try again tomorrow.', 503);
  if (/API_KEY_INVALID|API key not valid|API key expired/.test(reasons)) return new ProviderError('The YouTube key is not valid. Copy it again from Google Cloud.', 502);
  if (/accessNotConfigured|SERVICE_DISABLED/.test(reasons)) return new ProviderError('YouTube Data API v3 is not enabled for this key. Enable it in Google Cloud.', 502);
  if (/REFERRER_BLOCKED|referer|API_KEY_SERVICE_BLOCKED|PERMISSION_DENIED/.test(reasons)) return new ProviderError('Google blocked this YouTube key here. Check the key’s website and API restrictions.', 502);
  return e;
}

export function mapVideo({ id, snippet, statistics = {} }, followers) {
  const t = snippet.thumbnails || {};
  const text = `${snippet.title} ${snippet.description || ''}`;
  return {
    externalId: id,
    type: 'video',
    caption: snippet.title,
    hashtags: [...new Set((text.match(/#[\p{L}\p{M}\p{N}_]+/gu) || []).map((h) => h.slice(1).toLowerCase()))],
    imageUrl: (t.medium || t.default)?.url || null,
    permalink: `https://www.youtube.com/watch?v=${id}`,
    publishedAt: new Date(snippet.publishedAt),
    // Counts are missing when the owner hides likes or turns comments off.
    likes: count(statistics.likeCount),
    comments: count(statistics.commentCount),
    views: count(statistics.viewCount),
    shares: null, reach: null, impressions: null, // only available to the channel owner
    followersAtPost: followers || 0,
  };
}

export const createYouTube = (key, options) => {
  const get = async (resource, params) => {
    try {
      return await getJson(`${API}/${resource}?${new URLSearchParams({ ...params, key })}`, options);
    } catch (e) { throw explain(e); }
  };
  return {
    source: 'live',
    /** Accepts a channel link, an @handle or a channel ID. */
    normalize(input) {
      let s = input.trim();
      try { s = decodeURIComponent(s); } catch { /* keep as typed */ }
      const link = /youtube\.com\/(.+)$/i.exec(s);
      if (link) s = link[1].split(/[?#]/)[0].replace(/^(channel|user|c)\//, '').split('/')[0];
      s = s.replace(/^@/, '');
      if (isId(s)) return s;
      if (!/^[\p{L}\p{M}\p{N}._·-]{2,100}$/u.test(s) || ['watch', 'shorts', 'playlist', 'feed', 'live'].includes(s)) throw new ProviderError('Enter your channel link or @handle, for example youtube.com/@yourname.', 400);
      return s.toLowerCase();
    },
    async fetch({ username, today }) {
      const found = await get('channels', { part: 'snippet,statistics,contentDetails', ...(isId(username) ? { id: username } : { forHandle: `@${username}` }) });
      const channel = found.items?.[0];
      if (!channel) throw new ProviderError(`No YouTube channel found for @${username}. Copy the @handle from your channel page.`, 404);
      const followers = channel.statistics.hiddenSubscriberCount ? null : count(channel.statistics.subscriberCount);

      const posts = [];
      let pageToken;
      for (let page = 0; page < MAX_PAGES; page++) {
        let list;
        try {
          list = await get('playlistItems', { part: 'contentDetails', playlistId: channel.contentDetails.relatedPlaylists.uploads, maxResults: 50, ...(pageToken && { pageToken }) });
        } catch (e) {
          if (e.status === 404) break; // a channel without videos has no uploads list
          throw e;
        }
        const ids = (list.items || []).map((i) => i.contentDetails.videoId);
        if (ids.length) {
          const videos = await get('videos', { part: 'snippet,statistics', id: ids.join(',') });
          for (const v of videos.items) if (v.snippet.liveBroadcastContent !== 'upcoming') posts.push(mapVideo(v, followers));
        }
        pageToken = list.nextPageToken;
        if (!pageToken) break;
      }
      const handle = channel.snippet.customUrl?.replace(/^@/, '').toLowerCase();
      return {
        ...(handle && channel.snippet.customUrl.startsWith('@') && { username: handle }),
        displayName: channel.snippet.title,
        followers, following: null,
        snapshots: followers === null ? [] : [{ date: today, followers, following: null }],
        posts,
      };
    },
  };
};
