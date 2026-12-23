const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class ProviderError extends Error {
  constructor(message, status = 502) { super(message); this.status = status; }
}

/** GET JSON from a third-party API. Waits and retries on 429 and 5xx, honouring Retry-After. */
export async function getJson(url, { retries = 3, fetchImpl = fetch, baseDelay = 500 } = {}) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetchImpl(url, { signal: AbortSignal.timeout(10000) });
    } catch {
      if (attempt >= retries) throw new ProviderError('The platform could not be reached. Try again shortly.');
      await sleep(baseDelay * 2 ** attempt);
      continue;
    }
    if (res.ok) return res.json();
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable) {
      const body = await res.json().catch(() => ({}));
      throw Object.assign(new ProviderError(body.message || `The platform answered with ${res.status}.`, res.status === 400 || res.status === 404 ? 404 : 502), { body });
    }
    const wait = Number(res.headers.get('retry-after')) * 1000 || baseDelay * 2 ** attempt;
    // Don't hold a request open for a long penalty; the next scheduled sync will pick it up.
    if (attempt >= retries || wait > 15000) {
      throw new ProviderError(res.status === 429 ? 'The platform is limiting requests. Sync will retry automatically.' : 'The platform is having trouble. Sync will retry automatically.', 503);
    }
    await sleep(wait);
  }
}
