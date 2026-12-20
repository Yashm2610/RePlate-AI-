import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, CheckCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Link, navigate } from '../router';
import { api } from '../services/api';
import { onRealtimeReconnect, useRealtimeEvent, useRealtimeStatus } from '../services/realtime';
import type { AppNotification } from '../types';
import { cn, formatRelative } from '../utils';

const FALLBACK_POLL_MS = 60_000;

/** Header bell: unread count, recent updates, and a live/offline hint. */
export function NotificationBell() {
  const { user, addToast } = useApp();
  const status = useRealtimeStatus();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.listNotifications();
      setItems(res.items);
      setUnread(res.unread_count);
    } catch {
      /* keep what we have; the next poll or live event retries */
    }
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user?.id, load]);

  // Fallback: without a live connection, check the inbox every minute.
  useEffect(() => {
    if (status === 'live') return;
    const t = window.setInterval(() => document.visibilityState === 'visible' && load(), FALLBACK_POLL_MS);
    return () => window.clearInterval(t);
  }, [status, load]);
  useEffect(() => onRealtimeReconnect(load), [load]);

  useRealtimeEvent((event) => {
    if (event.type !== 'notification') return;
    const n = event.notification;
    setItems((prev) => [n, ...prev.filter((p) => p.id !== n.id)].slice(0, 30));
    setUnread((u) => u + 1);
    addToast('info', n.title, n.body, { href: n.donation_id ? `/app/donations/${n.donation_id}` : undefined });
  });

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const openItem = async (n: AppNotification) => {
    setOpen(false);
    if (!n.read_at) {
      setItems((prev) => prev.map((p) => (p.id === n.id ? { ...p, read_at: new Date().toISOString() } : p)));
      setUnread((u) => Math.max(0, u - 1));
      api.markNotificationRead(n.id).catch(() => load());
    }
    if (n.donation_id) navigate(`/app/donations/${n.donation_id}`);
  };

  const markAll = async () => {
    try {
      await api.markAllNotificationsRead();
      const now = new Date().toISOString();
      setItems((prev) => prev.map((p) => (p.read_at ? p : { ...p, read_at: now })));
      setUnread(0);
    } catch (err) {
      addToast('error', 'Could not mark as read', err instanceof Error ? err.message : undefined);
    }
  };

  if (!user) return null;
  const label = unread ? `Notifications, ${unread} unread` : 'Notifications';

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={label}
        title={label}
        className="relative rounded-lg p-2 text-warm-700 hover:bg-warm-100 hover:text-forest-900"
      >
        <Bell className="h-5 w-5" aria-hidden />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold leading-none text-white" aria-hidden>
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Notifications"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.12 }}
            className="absolute right-0 z-40 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-warm-200 bg-white shadow-raised"
          >
            <div className="flex items-center justify-between border-b border-warm-100 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-forest-950">Updates on your donations</p>
                <LiveHint />
              </div>
              {unread > 0 && (
                <button onClick={markAll} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-forest-700 hover:bg-forest-50">
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden /> Mark all read
                </button>
              )}
            </div>
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-warm-700">
                Nothing yet. You'll be told here when a donation you're part of is offered, accepted, picked up or delivered.
              </p>
            ) : (
              <ul className="max-h-96 divide-y divide-warm-100 overflow-y-auto">
                {items.map((n) => (
                  <li key={n.id}>
                    <button onClick={() => openItem(n)} className={cn('flex w-full gap-3 px-4 py-3 text-left hover:bg-warm-50', !n.read_at && 'bg-forest-50/50')}>
                      <span className={cn('mt-1.5 h-2 w-2 flex-none rounded-full', n.read_at ? 'bg-transparent' : 'bg-forest-600')} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className={cn('block text-sm', n.read_at ? 'text-warm-800' : 'font-semibold text-forest-950')}>{n.title}</span>
                        {n.body && <span className="mt-0.5 line-clamp-2 block text-xs text-warm-700">{n.body}</span>}
                        <span className="mt-1 block text-xs text-warm-600">{formatRelative(n.created_at)}{!n.read_at && <span className="sr-only"> (unread)</span>}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="border-t border-warm-100 px-4 py-2 text-right">
              <Link to="/app" onClick={() => setOpen(false)} className="text-xs font-semibold text-forest-700 hover:underline">Go to dashboard</Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Small status line: are updates arriving live, or is the page refreshing on a timer? */
export function LiveHint({ className }: { className?: string }) {
  const status = useRealtimeStatus();
  const live = status === 'live';
  return (
    <span className={cn('flex items-center gap-1.5 text-xs text-warm-700', className)} title={live ? 'Changes appear as they happen.' : 'Live connection unavailable: pages refresh every 20–60 seconds instead.'}>
      <span className={cn('h-2 w-2 rounded-full', live ? 'bg-emerald-500' : status === 'connecting' ? 'bg-amber-400' : 'bg-warm-400')} aria-hidden />
      {live ? 'Live updates on' : status === 'connecting' ? 'Connecting…' : 'Refreshing periodically'}
    </span>
  );
}
