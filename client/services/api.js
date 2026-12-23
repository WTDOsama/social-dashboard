import { storage } from './storage.js';

const BASE = `${import.meta.env.VITE_API_URL || ''}/api`;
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
  const data = await res.json().catch(() => ({}));
  throw Object.assign(new Error(data.message || 'Something went wrong. Try again.'), { status: res.status, field: data.field });
}

export async function api(path, options) {
  const res = await request(path, options);
  return res.status === 204 ? null : res.json();
}

export async function download(path, fallbackName) {
  const res = await request(path);
  const name = /filename="?([^";]+)/.exec(res.headers.get('Content-Disposition') || '')?.[1] || fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
