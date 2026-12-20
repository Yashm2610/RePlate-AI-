import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Building2,
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  LineChart,
  Leaf,
  LogOut,
  Menu,
  MessageSquareText,
  PackageSearch,
  Truck,
  UserCircle,
  X
} from 'lucide-react';
import { Link, useLocation } from '../router';
import { useApp } from '../context/AppContext';
import { auth } from '../services/api';
import type { UserRole } from '../types';
import { Alert, Button } from './ui';
import { LiveHint, NotificationBell } from './NotificationBell';
import { cn } from '../utils';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
}

const NAV: Record<UserRole, NavItem[]> = {
  donor: [
    { to: '/app', label: 'My donations', icon: <LayoutDashboard className="h-4 w-4" /> },
    { to: '/app/impact', label: 'Platform impact', icon: <BarChart3 className="h-4 w-4" /> }
  ],
  ngo: [
    { to: '/app', label: 'Available food', icon: <PackageSearch className="h-4 w-4" /> },
    { to: '/app/rescues', label: 'My rescues', icon: <Truck className="h-4 w-4" /> },
    { to: '/app/ngo', label: 'NGO profile', icon: <Building2 className="h-4 w-4" /> },
    { to: '/app/impact', label: 'Platform impact', icon: <BarChart3 className="h-4 w-4" /> }
  ],
  admin: [
    { to: '/app', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    { to: '/app/donations', label: 'Donations', icon: <ClipboardList className="h-4 w-4" /> },
    { to: '/app/ngos', label: 'NGOs', icon: <Building2 className="h-4 w-4" /> },
    { to: '/app/analytics', label: 'Analytics', icon: <LineChart className="h-4 w-4" /> },
    { to: '/app/impact', label: 'Platform impact', icon: <BarChart3 className="h-4 w-4" /> }
  ]
};

const ROLE_LABEL: Record<UserRole, string> = { donor: 'Donor', ngo: 'NGO', admin: 'Administrator' };

function isActive(to: string, path: string) {
  if (to === '/app') return path === '/app';
  return path === to || path.startsWith(`${to}/`);
}

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn('flex h-8 w-8 items-center justify-center rounded-xl bg-lime-300 text-forest-950 shadow-glow', className)} aria-hidden>
      <Leaf className="h-4 w-4" strokeWidth={2.5} />
    </span>
  );
}

function Brand({ dark }: { dark?: boolean }) {
  return (
    <Link to="/app" className={cn('flex items-center gap-2.5 rounded font-display text-lg font-extrabold tracking-tight', dark ? 'text-white' : 'text-forest-950')}>
      <BrandMark />
      <span>RePlate <span className={dark ? 'text-lime-300' : 'text-forest-600'}>AI</span></span>
    </Link>
  );
}

function SidebarNav({ role, path, onNavigate }: { role: UserRole; path: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {NAV[role].map((item) => {
        const active = isActive(item.to, path);
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative flex items-center gap-3 rounded-full px-3.5 py-2.5 text-sm font-semibold transition-colors',
              active ? 'text-forest-950' : 'text-forest-200 hover:bg-white/[0.06] hover:text-white'
            )}
          >
            {active && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-full bg-lime-300 shadow-glow" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
            <span className="relative" aria-hidden>{item.icon}</span>
            <span className="relative">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function UserMenu() {
  const { user, signOut } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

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

  if (!user) return null;
  const initials = user.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2.5 ring-1 ring-transparent transition hover:bg-white hover:ring-warm-200"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-forest-700 to-forest-500 text-xs font-bold text-white ring-2 ring-lime-300" aria-hidden>{initials}</span>
        <span className="hidden text-left sm:block">
          <span className="block max-w-[10rem] truncate text-sm font-semibold leading-tight">{user.name}</span>
          <span className="block max-w-[10rem] truncate text-xs text-warm-700">{user.organization}</span>
        </span>
        <ChevronDown className="h-4 w-4 text-warm-600" aria-hidden />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.12 }}
            className="absolute right-0 z-40 mt-2 w-60 rounded-xl border border-warm-200 bg-white p-1.5 shadow-raised"
          >
            <div className="border-b border-warm-100 px-3 py-2">
              <p className="truncate text-sm font-semibold">{user.email}</p>
              <p className="text-xs text-warm-700">{ROLE_LABEL[user.role]}</p>
            </div>
            <Link to="/app/account" role="menuitem" onClick={() => setOpen(false)} className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-warm-100">
              <UserCircle className="h-4 w-4" aria-hidden /> Account & security
            </Link>
            <button role="menuitem" onClick={() => signOut()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-warm-100">
              <LogOut className="h-4 w-4" aria-hidden /> Sign out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function VerificationBanner() {
  const { user, session, addToast } = useApp();
  const [busy, setBusy] = useState(false);
  if (!user || user.email_verified || session?.demo) return null;
  const resend = async () => {
    setBusy(true);
    try {
      addToast('success', await auth.resendVerification(), `Sent to ${user.email}.`);
    } catch (err) {
      addToast('error', 'Could not send email', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Alert
      tone="warning"
      className="mb-6"
      title="Verify your email address"
      action={<Button size="sm" variant="secondary" loading={busy} onClick={resend}>Resend link</Button>}
    >
      We sent a link to {user.email}. Some actions may be blocked until it is confirmed.
    </Alert>
  );
}

export function AppShell({ children, onOpenAssistant }: { children: React.ReactNode; onOpenAssistant?: () => void }) {
  const { role, session } = useApp();
  const { path } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [path]);
  if (!role) return null;

  return (
    <div className="min-h-screen lg:pl-64">
      <a href="#main" className="sr-only z-50 rounded bg-white px-3 py-2 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>

      {/* Desktop sidebar */}
      <aside className="bg-aurora-dark fixed inset-y-0 left-0 hidden w-64 flex-col bg-forest-950 px-4 py-5 lg:flex">
        <div className="px-1"><Brand dark /></div>
        <p className="mt-8 truncate px-3.5 text-[11px] font-bold uppercase tracking-[0.08em] text-forest-400">{ROLE_LABEL[role]} workspace</p>
        <div className="mt-2"><SidebarNav role={role} path={path} /></div>
        {session?.demo && (
          <p className="mt-auto rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-3 text-xs leading-relaxed text-forest-200">
            <span className="mb-0.5 block font-semibold text-lime-300">Demo account</span>
            Sample data, shared with other visitors.
          </p>
        )}
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <motion.div className="absolute inset-0 bg-forest-950/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'tween', duration: 0.2 }}
              className="bg-aurora-dark absolute inset-y-0 left-0 flex w-72 flex-col bg-forest-950 px-4 py-5 shadow-overlay"
              aria-label="Navigation"
            >
              <div className="flex items-center justify-between">
                <Brand dark />
                <button onClick={() => setMobileOpen(false)} className="rounded-full p-1.5 text-forest-200 hover:bg-white/10 hover:text-white" aria-label="Close navigation">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-6"><SidebarNav role={role} path={path} onNavigate={() => setMobileOpen(false)} /></div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-warm-200/70 bg-paper/80 px-4 backdrop-blur-md sm:px-6 lg:px-8">
        <button onClick={() => setMobileOpen(true)} className="rounded-full p-2 hover:bg-warm-100 lg:hidden" aria-label="Open navigation" aria-expanded={mobileOpen}>
          <Menu className="h-5 w-5" />
        </button>
        <div className="lg:hidden"><Brand /></div>
        <div className="ml-auto flex items-center gap-2">
          <LiveHint className="hidden md:flex" />
          {onOpenAssistant && role !== 'donor' && (
            <Button variant="ghost" size="sm" icon={<MessageSquareText className="h-4 w-4" />} onClick={onOpenAssistant}>
              <span className="hidden sm:inline">Assistant</span>
            </Button>
          )}
          <NotificationBell />
          <UserMenu />
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <VerificationBanner />
        {children}
      </main>
    </div>
  );
}
