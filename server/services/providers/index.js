import { ProviderError } from '../http.js';
import bluesky from './bluesky.js';
import sample from './sample.js';
import { createYouTube } from './youtube.js';

export const providers = { bluesky, instagram: sample, tiktok: sample, youtube: sample, x: sample };

/** YouTube is live once there is a key; without one it stays on sample data. */
export function enableYouTube(key) {
  if (key?.trim()) providers.youtube = createYouTube(key.trim());
}
export const livePlatforms = () => Object.keys(providers).filter((p) => providers[p].source === 'live');

/** An account keeps the kind of data it was connected with, so real and generated numbers never mix. */
export function providerFor({ platform, source }) {
  const provider = providers[platform];
  if (source === 'sample' && provider.source === 'live') return sample;
  if (source === 'live' && provider.source === 'sample') throw new ProviderError('The YouTube key is missing from the site’s settings.', 503);
  return provider;
}
