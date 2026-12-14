import { useCallback, useEffect, useRef, useState } from 'react';

interface Resource<T> {
  data: T | undefined;
  error: unknown;
  loading: boolean;
  /** Re-fetch; keeps showing current data while loading. */
  reload: () => Promise<void>;
  setData: (updater: (prev: T | undefined) => T | undefined) => void;
}

/**
 * Fetch data, track loading/error state, ignore stale responses, and optionally
 * poll while the tab is visible (live updates until WebSockets land in Phase 5).
 */
export function useResource<T>(fetcher: () => Promise<T>, deps: unknown[], { pollMs }: { pollMs?: number } = {}): Resource<T> {
  const [data, setDataState] = useState<T>();
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const load = useCallback(async (background = false) => {
    const id = ++requestId.current;
    if (!background) setLoading(true);
    try {
      const result = await fetcherRef.current();
      if (id === requestId.current) {
        setDataState(result);
        setError(null);
      }
    } catch (err) {
      // Background refreshes keep the last good data on screen.
      if (id === requestId.current && !background) setError(err);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setDataState(undefined);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    if (!pollMs) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load(true);
    }, pollMs);
    return () => window.clearInterval(timer);
  }, [pollMs, load]);

  const setData = useCallback((updater: (prev: T | undefined) => T | undefined) => setDataState(updater), []);
  return { data, error, loading, reload: () => load(), setData };
}
