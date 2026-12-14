import React, { useEffect, useSyncExternalStore } from 'react';

/**
 * Minimal hash router (no dependency): URLs look like `#/app/donations/DON-123?tab=history`.
 * Hash routing works on any static host without rewrite rules and keeps
 * browser back/forward and deep links working.
 */
export interface Location {
  path: string;
  query: URLSearchParams;
}

function read(): Location {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [path, search = ''] = raw.split('?');
  return { path: path.replace(/\/+$/, '') || '/', query: new URLSearchParams(search) };
}

let snapshot = read();
const subscribers = new Set<() => void>();
window.addEventListener('hashchange', () => {
  snapshot = read();
  subscribers.forEach((fn) => fn());
});

export function useLocation(): Location {
  return useSyncExternalStore(
    (fn) => {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },
    () => snapshot
  );
}

export function navigate(to: string, { replace = false } = {}) {
  const target = `#${to.startsWith('/') ? to : `/${to}`}`;
  if (replace) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${target}`);
    snapshot = read();
    subscribers.forEach((fn) => fn());
  } else {
    window.location.hash = target;
  }
  window.scrollTo({ top: 0 });
}

/** Match `/app/donations/:id` against a path; returns params or null. */
export function matchPath(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split('/').filter(Boolean);
  const a = path.split('/').filter(Boolean);
  if (p.length !== a.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(a[i]);
    else if (p[i] !== a[i]) return null;
  }
  return params;
}

export function Link({ to, className, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  return (
    <a href={`#${to}`} className={className} {...rest}>
      {children}
    </a>
  );
}

/** Email links point at `/?verify_email=…` / `/?reset_password=…`; move them into the hash route. */
export function useLegacyQueryRedirect() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verify = params.get('verify_email');
    const reset = params.get('reset_password');
    if (!verify && !reset) return;
    const target = verify ? `/verify-email?token=${encodeURIComponent(verify)}` : `/reset-password?token=${encodeURIComponent(reset!)}`;
    window.history.replaceState(null, '', `${window.location.pathname}#${target}`);
    snapshot = read();
    subscribers.forEach((fn) => fn());
  }, []);
}
