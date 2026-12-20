import { useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { matchPath, navigate, useLegacyQueryRedirect, useLocation } from './router';
import { useApp } from './context/AppContext';
import type { UserRole } from './types';
import { AppShell } from './components/AppShell';
import { ToastContainer } from './components/ToastContainer';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';
import { EmptyState, Button } from './components/ui';
import { LandingPage } from './pages/LandingPage';
import { ForgotPasswordPage, RegisterPage, ResetPasswordPage, SignInPage, VerifyEmailPage } from './pages/AuthPages';
import { DonorDashboard } from './pages/DonorDashboard';
import { NgoProfilePage, NgoQueuePage, NgoRescuesPage } from './pages/NgoPages';
import { AdminDonationsPage, AdminNgosPage, AdminOverviewPage } from './pages/AdminPages';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { DonationDetailPage } from './pages/DonationDetailPage';
import { ImpactPage } from './pages/ImpactPage';
import { AccountPage } from './pages/AccountPage';

const HOME: Record<UserRole, () => JSX.Element> = {
  donor: DonorDashboard,
  ngo: NgoQueuePage,
  admin: AdminOverviewPage
};

/** Authenticated routes: path pattern, allowed roles, page. */
const APP_ROUTES: { pattern: string; roles: UserRole[]; render: (params: Record<string, string>) => JSX.Element }[] = [
  { pattern: '/app/donations/:id', roles: ['donor', 'ngo', 'admin'], render: (p) => <DonationDetailPage key={p.id} id={p.id} /> },
  { pattern: '/app/donations', roles: ['admin'], render: () => <AdminDonationsPage /> },
  { pattern: '/app/ngos', roles: ['admin'], render: () => <AdminNgosPage /> },
  { pattern: '/app/analytics', roles: ['admin'], render: () => <AnalyticsPage /> },
  { pattern: '/app/rescues', roles: ['ngo'], render: () => <NgoRescuesPage /> },
  { pattern: '/app/ngo', roles: ['ngo'], render: () => <NgoProfilePage /> },
  { pattern: '/app/impact', roles: ['donor', 'ngo', 'admin'], render: () => <ImpactPage /> },
  { pattern: '/app/account', roles: ['donor', 'ngo', 'admin'], render: () => <AccountPage /> }
];

function NotFound({ home }: { home: string }) {
  return (
    <EmptyState title="Page not found" description="The page you were looking for doesn't exist or you don't have access to it." action={<Button onClick={() => navigate(home)}>Go home</Button>} />
  );
}

function AuthenticatedApp({ path }: { path: string }) {
  const { role } = useApp();
  const [assistantOpen, setAssistantOpen] = useState(false);
  if (!role) return null;

  let page: JSX.Element;
  if (path === '/app') {
    const Home = HOME[role];
    page = <Home />;
  } else {
    const match = APP_ROUTES.map((r) => ({ r, params: matchPath(r.pattern, path) })).find((m) => m.params);
    page = match && match.r.roles.includes(role) ? match.r.render(match.params!) : <NotFound home="/app" />;
  }

  return (
    <>
      <AppShell onOpenAssistant={() => setAssistantOpen(true)}>{page}</AppShell>
      <AiAssistantDrawer open={assistantOpen} onClose={() => setAssistantOpen(false)} />
    </>
  );
}

export default function App() {
  useLegacyQueryRedirect();
  const { path } = useLocation();
  const { session } = useApp();
  const isApp = path === '/app' || path.startsWith('/app/');
  const isGuestOnly = path === '/signin' || path === '/register' || path === '/forgot-password';

  // Route guards: protected pages need a session; sign-in pages bounce signed-in users.
  useEffect(() => {
    if (isApp && !session) navigate(`/signin?next=${encodeURIComponent(path)}`, { replace: true });
    else if (isGuestOnly && session) navigate('/app', { replace: true });
  }, [isApp, isGuestOnly, session, path]);

  let content: JSX.Element | null;
  if (isApp) content = session ? <AuthenticatedApp path={path} /> : null;
  else if (path === '/') content = <LandingPage />;
  else if (path === '/signin') content = <SignInPage />;
  else if (path === '/register') content = <RegisterPage />;
  else if (path === '/forgot-password') content = <ForgotPasswordPage />;
  else if (path === '/reset-password') content = <ResetPasswordPage />;
  else if (path === '/verify-email') content = <VerifyEmailPage />;
  else content = <div className="mx-auto max-w-lg px-4 py-24"><NotFound home="/" /></div>;

  return (
    // reducedMotion="user" disables transform/layout animations for prefers-reduced-motion users.
    <MotionConfig reducedMotion="user">
      {content}
      <ToastContainer />
    </MotionConfig>
  );
}
