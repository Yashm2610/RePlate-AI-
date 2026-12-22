/**
 * Live updates over a WebSocket, with polling as the fallback.
 *
 * One connection per tab, opened while someone is signed in. It authenticates
 * with the current access token in the first message (not the URL, so tokens
 * never end up in server access logs), pings every 25 s, and reconnects with
 * exponential backoff. When the server closes with 4001 (token expired) it
 * reconnects at once with a refreshed token.
 *
 * Pages never depend on this: useResource keeps polling while the socket is
 * down, and re-fetches once it comes back in case events were missed.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { RealtimeEvent } from '../types';
import { REALTIME_URL, getSession, onSessionChange, validAccessToken } from './api';

export type RealtimeStatus = 'offline' | 'connecting' | 'live';

type EventListener = (event: RealtimeEvent) => void;

const PING_MS = 25_000;
const MAX_BACKOFF_MS = 30_000;

let socket: WebSocket | null = null;
let status: RealtimeStatus = 'offline';
let attempts = 0;
let reconnectTimer: number | undefined;
let pingTimer: number | undefined;
let wanted = false;
const eventListeners = new Set<EventListener>();
const statusListeners = new Set<() => void>();
const reconnectListeners = new Set<() => void>();

function setStatus(next: RealtimeStatus) {
  if (next === status) return;
  const wasLive = status === 'live';
  status = next;
  statusListeners.forEach((fn) => fn());
  if (next === 'live' && !wasLive && attempts > 0) reconnectListeners.forEach((fn) => fn());
}

function clearTimers() {
  window.clearTimeout(reconnectTimer);
  window.clearInterval(pingTimer);
}

function scheduleReconnect(immediate = false) {
  if (!wanted) return;
  clearTimers();
  const delay = immediate ? 0 : Math.min(MAX_BACKOFF_MS, 1000 * 2 ** Math.min(attempts, 5)) * (0.75 + Math.random() * 0.5);
  attempts += 1;
  reconnectTimer = window.setTimeout(connect, delay);
}

async function connect() {
  if (!wanted || socket) return;
  if (typeof WebSocket === 'undefined') return;
  setStatus('connecting');
  const token = await validAccessToken().catch(() => null);
  if (!token || !wanted) {
    setStatus('offline');
    if (wanted) scheduleReconnect();
    return;
  }
  let ws: WebSocket;
  try {
    ws = new WebSocket(REALTIME_URL);
  } catch {
    setStatus('offline');
    scheduleReconnect();
    return;
  }
  socket = ws;
  ws.onopen = () => ws.send(JSON.stringify({ type: 'auth', token }));
  ws.onmessage = (msg) => {
    let data: any;
    try {
      data = JSON.parse(msg.data);
    } catch {
      return;
    }
    if (data.type === 'ready') {
      setStatus('live');
      attempts = 0;
      window.clearInterval(pingTimer);
      pingTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'ping' }));
      }, PING_MS);
    } else if (data.type === 'donation.changed' || data.type === 'notification') {
      eventListeners.forEach((fn) => fn(data as RealtimeEvent));
    }
  };
  ws.onclose = (ev) => {
    if (socket === ws) socket = null;
    window.clearInterval(pingTimer);
    setStatus('offline');
    // 4001: token expired/invalid → reconnect now with a refreshed token.
    scheduleReconnect(ev.code === 4001 && attempts < 3);
  };
  ws.onerror = () => ws.close();
}

/** Hosts without WebSocket support (e.g. serverless) build with VITE_REALTIME_ENABLED=false; pages then poll. */
const REALTIME_ENABLED = import.meta.env.VITE_REALTIME_ENABLED !== 'false';

function start() {
  if (!REALTIME_ENABLED || wanted) return;
  wanted = true;
  attempts = 0;
  connect();
}

function stop() {
  wanted = false;
  clearTimers();
  const ws = socket;
  socket = null;
  ws?.close(1000);
  setStatus('offline');
}

// Follow the auth session: connect when signed in, disconnect on sign-out.
if (typeof window !== 'undefined') {
  if (getSession()) start();
  onSessionChange((session, reason) => {
    if (!session) stop();
    else if (reason === 'signed-in') {
      stop();
      start();
    } else start();
  });
  // Laptops waking up / tabs coming back: reconnect promptly.
  window.addEventListener('online', () => wanted && !socket && scheduleReconnect(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wanted && !socket) scheduleReconnect(true);
  });
}

export function onRealtimeEvent(fn: EventListener): () => void {
  eventListeners.add(fn);
  return () => eventListeners.delete(fn);
}

/** Called after the socket comes back from a drop (events may have been missed). */
export function onRealtimeReconnect(fn: () => void): () => void {
  reconnectListeners.add(fn);
  return () => reconnectListeners.delete(fn);
}

export function useRealtimeStatus(): RealtimeStatus {
  return useSyncExternalStore(
    (fn) => {
      statusListeners.add(fn);
      return () => statusListeners.delete(fn);
    },
    () => status,
    () => 'offline'
  );
}

/** Subscribe a component to live events; the latest callback is always used. */
export function useRealtimeEvent(fn: EventListener) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => onRealtimeEvent((e) => ref.current(e)), []);
}
