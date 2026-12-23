import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { useLive } from './live.js';

/** Loads `path`, keeps the old data on screen while refreshing, and refreshes on live events. */
export function useApi(path, live = 'data') {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const current = useRef(null);

  const load = useCallback(async () => {
    current.current?.abort();
    const abort = new AbortController();
    current.current = abort;
    setState((s) => ({ ...s, loading: true }));
    try {
      const data = await api(path, { signal: abort.signal });
      if (!abort.signal.aborted) setState({ data, error: null, loading: false });
    } catch (error) {
      if (!abort.signal.aborted) setState((s) => ({ ...s, error, loading: false }));
    }
  }, [path]);

  useEffect(() => { load(); return () => current.current?.abort(); }, [load]);

  const timer = useRef();
  const refresh = useCallback(() => { clearTimeout(timer.current); timer.current = setTimeout(load, 250); }, [load]);
  useEffect(() => () => clearTimeout(timer.current), [refresh]);
  useLive(live, refresh);
  return { ...state, reload: load };
}
