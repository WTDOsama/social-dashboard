import { useEffect } from 'react';
import { browserDemo, request } from './api.js';

const bus = new EventTarget();
export const announce = (name) => bus.dispatchEvent(new Event(name));

/** Runs `fn` when the server reports a change. `name` is "data" or "notification". */
export function useLive(name, fn) {
  useEffect(() => {
    bus.addEventListener(name, fn);
    return () => bus.removeEventListener(name, fn);
  }, [name, fn]);
}

/** Keeps one server-sent-events connection open. Uses fetch because EventSource can't send the login token. */
export function useLiveConnection() {
  useEffect(() => {
    if (browserDemo.on()) {
      const timer = setInterval(async () => {
        await (await browserDemo.load()).tick();
        announce('data');
        announce('notification');
      }, 12000);
      return () => clearInterval(timer);
    }
    const abort = new AbortController();
    let retry; let delay = 1000;
    async function connect() {
      try {
        const res = await request('/stream', { signal: abort.signal });
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          delay = 1000;
          buffer += value;
          const messages = buffer.split('\n\n');
          buffer = messages.pop();
          for (const m of messages) {
            const event = /^event: (.+)$/m.exec(m)?.[1];
            if (event) announce(event);
          }
        }
      } catch (e) {
        if (e.name === 'AbortError' || e.status === 401) return;
      }
      if (abort.signal.aborted) return;
      retry = setTimeout(() => { announce('data'); connect(); }, delay);
      delay = Math.min(delay * 2, 30000);
    }
    connect();
    return () => { abort.abort(); clearTimeout(retry); };
  }, []);
}
