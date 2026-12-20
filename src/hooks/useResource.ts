import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeEvent } from '../types';
import { onRealtimeEvent, onRealtimeReconnect, useRealtimeStatus } from '../services/realtime';

interface Resource<T> {
  data: T | undefined;
  error: unknown;
  loading: boolean;
  /** Re-fetch; keeps showing current data while loading. */
  reload: () => Promise<void>;
  setData: (updater: (prev: T | undefined) => T | undefined) => void;
}

interface ResourceOptions {
  /** Poll interval while the tab is visible and live updates are unavailable. */
  pollMs?: number;
  /**
   * Re-fetch when a matching live event arrives (true = any donation change).
   * While the live connection is up, polling slows to a rare safety re-sync.
   */
  live?: boolean | ((event: RealtimeEvent) => boolean);
}

const LIVE_RESYNC_MS = 180_000;
const LIVE_DEBOUNCE_MS = 400;

/**
 * Fetch data, track loading/error state, ignore stale responses, refresh on
 * live events, and poll as a fallback while the tab is visible.
 */
export function useResource<T>(fetcher: () => Promise<T>, deps: unknown[], { pollMs, live }: ResourceOptions = {}): Resource<T> {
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

  const realtime = useRealtimeStatus();
  const liveRef = useRef(live);
  liveRef.current = live;
  const isLive = Boolean(live) && realtime === 'live';
  const interval = pollMs && isLive ? Math.max(pollMs * 6, LIVE_RESYNC_MS) : pollMs;

  useEffect(() => {
    if (!interval) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load(true);
    }, interval);
    return () => window.clearInterval(timer);
  }, [interval, load]);

  const enabled = Boolean(live);
  useEffect(() => {
    if (!enabled) return;
    let debounce: number | undefined;
    const offEvent = onRealtimeEvent((event) => {
      const match = liveRef.current;
      const relevant = typeof match === 'function' ? match(event) : event.type === 'donation.changed';
      if (!relevant) return;
      window.clearTimeout(debounce);
      debounce = window.setTimeout(() => load(true), LIVE_DEBOUNCE_MS);
    });
    const offReconnect = onRealtimeReconnect(() => load(true));
    return () => {
      window.clearTimeout(debounce);
      offEvent();
      offReconnect();
    };
  }, [enabled, load]);

  const setData = useCallback((updater: (prev: T | undefined) => T | undefined) => setDataState(updater), []);
  return { data, error, loading, reload: () => load(), setData };
}
