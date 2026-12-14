import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ToastMessage, UserRole } from '../types';
import { auth, getSession, onSessionChange, type AuthUser, type Session } from '../services/api';
import { navigate } from '../router';

interface AppContextType {
  session: Session | null;
  user: AuthUser | null;
  role: UserRole | null;
  signOut: (everywhere?: boolean) => Promise<void>;
  toasts: ToastMessage[];
  addToast: (type: ToastMessage['type'], title: string, message?: string) => void;
  removeToast: (id: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSessionState] = useState<Session | null>(getSession);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const removeToast = useCallback((id: string) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);
  const addToast = useCallback(
    (type: ToastMessage['type'], title: string, message = '') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
      window.setTimeout(() => removeToast(id), type === 'error' ? 7000 : 4500);
    },
    [removeToast]
  );

  useEffect(
    () =>
      onSessionChange((next, reason) => {
        setSessionState(next);
        if (reason === 'expired') {
          addToast('error', 'Your session has ended', 'Please sign in again to continue.');
          navigate(`/signin?next=${encodeURIComponent(window.location.hash.replace(/^#/, ''))}`);
        }
      }),
    [addToast]
  );

  // Refresh the profile once per load (picks up email verification, role or org changes).
  useEffect(() => {
    if (getSession()) auth.me().catch(() => undefined);
  }, []);

  const signOut = useCallback(
    async (everywhere = false) => {
      try {
        if (everywhere) await auth.logoutEverywhere();
        else await auth.logout();
        addToast('info', everywhere ? 'Signed out on all devices' : 'Signed out');
      } catch (err) {
        addToast('error', 'Sign-out failed', err instanceof Error ? err.message : undefined);
        return;
      }
      navigate('/');
    },
    [addToast]
  );

  const value = useMemo(
    () => ({ session, user: session?.user ?? null, role: session?.user.role ?? null, signOut, toasts, addToast, removeToast }),
    [session, signOut, toasts, addToast, removeToast]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within an AppProvider');
  return context;
};
