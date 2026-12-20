import { useState } from 'react';
import { KeyRound, LogOut, MailCheck, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { auth } from '../services/api';
import { Badge, Button, Card, CardHeader, PageHeader } from '../components/ui';
import { navigate } from '../router';
import { formatDateTime } from '../utils';

export function AccountPage() {
  const { user, session, signOut, addToast } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  if (!user) return null;

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader title="Account & security" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card as="section">
          <CardHeader title="Profile" />
          <dl className="grid grid-cols-3 gap-x-4 gap-y-3 p-5 text-sm">
            <dt className="text-warm-700">Name</dt><dd className="col-span-2 font-medium">{user.name}</dd>
            <dt className="text-warm-700">Email</dt>
            <dd className="col-span-2 flex flex-wrap items-center gap-2 font-medium">
              {user.email}
              <Badge tone={user.email_verified ? 'success' : 'warning'}>{user.email_verified ? 'Verified' : 'Not verified'}</Badge>
            </dd>
            <dt className="text-warm-700">Organisation</dt><dd className="col-span-2 font-medium">{user.organization}</dd>
            <dt className="text-warm-700">Role</dt><dd className="col-span-2 font-medium capitalize">{user.role === 'ngo' ? 'NGO' : user.role}</dd>
            <dt className="text-warm-700">Member since</dt><dd className="col-span-2 font-medium">{formatDateTime(user.created_at)}</dd>
          </dl>
          {!user.email_verified && !session?.demo && (
            <div className="border-t border-warm-100 px-5 py-3">
              <Button size="sm" variant="secondary" icon={<MailCheck className="h-3.5 w-3.5" />} loading={busy === 'verify'} onClick={() => run('verify', async () => {
                try {
                  addToast('success', await auth.resendVerification());
                } catch (err) {
                  addToast('error', 'Could not send email', err instanceof Error ? err.message : undefined);
                }
              })}>
                Resend verification email
              </Button>
            </div>
          )}
        </Card>

        <Card as="section">
          <CardHeader title="Security" />
          <div className="space-y-5 p-5 text-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="flex items-center gap-2 font-semibold"><KeyRound className="h-4 w-4" aria-hidden />Password</p>
                <p className="mt-0.5 text-warm-700">We'll email you a reset link. Changing it signs out every device.</p>
              </div>
              <Button size="sm" variant="secondary" disabled={session?.demo} loading={busy === 'reset'} onClick={() => run('reset', async () => {
                try {
                  addToast('success', 'Reset link sent', await auth.requestPasswordReset(user.email));
                } catch (err) {
                  addToast('error', 'Could not send link', err instanceof Error ? err.message : undefined);
                }
              })}>
                Send reset link
              </Button>
            </div>
            <div className="flex items-start justify-between gap-4 border-t border-warm-100 pt-5">
              <div>
                <p className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4" aria-hidden />Sessions</p>
                <p className="mt-0.5 text-warm-700">Sign out on every device, for example after using a shared computer.</p>
              </div>
              <Button size="sm" variant="danger" icon={<LogOut className="h-3.5 w-3.5" />} loading={busy === 'all'} onClick={() => run('all', () => signOut(true))}>
                Sign out everywhere
              </Button>
            </div>
          </div>
        </Card>
      </div>
      {session?.demo && <p className="mt-6 text-xs text-warm-700">You are using a shared demo account. <button className="font-semibold text-forest-700 underline" onClick={() => navigate('/register')}>Create your own account</button> to keep your data private.</p>}
    </>
  );
}
