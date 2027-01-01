import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { useAuth } from './auth.jsx';

// Loads something from the API and keeps it until reload() is called.
export function useResource(path) {
  const { refresh } = useAuth();
  const [state, setState] = useState({ data: null, error: '' });
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const turn = ++latest.current; // ignore answers that arrive late
    try {
      const data = await api(path);
      if (turn === latest.current) setState({ data, error: '' });
    } catch (err) {
      if (err.status === 401) refresh(); // the session ended: back to the login page
      else if (turn === latest.current) setState((s) => ({ ...s, error: err.message }));
    }
  }, [path, refresh]);

  useEffect(() => { reload(); return () => { latest.current += 1; }; }, [reload]);
  return { ...state, reload };
}

// A searchable list that loads 50 rows at a time.
export function useList(path, filters) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
  const { data, error, reload } = useResource(`${path}?${query}`);
  const [more, setMore] = useState({ items: [], hasMore: null });
  const [moreError, setMoreError] = useState('');
  useEffect(() => { setMore({ items: [], hasMore: null }); setMoreError(''); }, [data]);

  const items = data ? [...data.items, ...more.items] : null;
  const loadMore = async () => {
    try {
      const next = await api(`${path}?${query}&offset=${items.length}`);
      setMore((m) => ({ items: [...m.items, ...next.items], hasMore: next.hasMore }));
    } catch (err) { setMoreError(err.message); }
  };
  return { items, hasMore: more.hasMore ?? data?.hasMore, loadMore, error: error || moreError, reload };
}

// Waits until typing stops, so a search is not sent for every letter.
export function useDebounced(value, delay = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}
