import { storage } from './storage.js';

// Accepts the address with or without https://, a trailing slash or /api.
const host = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '').replace(/\/api$/, '');
const BASE = `${host && !/^https?:\/\//.test(host) ? 'https://' : ''}${host}/api`;
// Demo without a server: requests are answered in the browser by services/demo.
export const canRunInBrowser = !host;
export const browserDemo = {
  on: () => canRunInBrowser && storage.get('browser-demo') === '1',
  set: (on) => (on ? storage.set('browser-demo', '1') : storage.remove('browser-demo')),
  load: () => import('./demo/index.js'),
};
export const token = {
  get: () => storage.get('token'),
  set: (t) => (t ? storage.set('token', t) : storage.remove('token')),
};

export async function request(path, { method = 'GET', body, signal } = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method, signal, body: body && JSON.stringify(body),
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token.get() && { Authorization: `Bearer ${token.get()}` }) },
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error('Can’t reach the server. Check your connection and try again.');
  }
  if (res.ok) return res;
  if (res.status === 401 && token.get()) window.dispatchEvent(new Event('session-ended'));
  const data = await res.json().catch(() => null);
  // Our API always answers in JSON, so anything else means the request went to the wrong place.
  if (!data) throw Object.assign(new Error('The dashboard server didn’t answer. If you run this site, check VITE_API_URL and redeploy.'), { status: res.status });
  throw Object.assign(new Error(data.message || 'Something went wrong. Try again.'), { status: res.status, field: data.field });
}

export async function api(path, options) {
  if (browserDemo.on()) return (await browserDemo.load()).handle(path, options);
  const res = await request(path, options);
  return res.status === 204 ? null : res.json();
}

export async function download(path, fallbackName) {
  let name; let blob;
  if (browserDemo.on()) {
    const made = await (await browserDemo.load()).file(path);
    name = made.name;
    blob = new Blob([made.text], { type: 'text/csv' });
  } else {
    const res = await request(path);
    name = /filename="?([^";]+)/.exec(res.headers.get('Content-Disposition') || '')?.[1] || fallbackName;
    blob = await res.blob();
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
