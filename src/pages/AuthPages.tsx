import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, MailCheck } from 'lucide-react';
import { ApiError, auth } from '../services/api';
import { FOOD_CATEGORIES, type FoodCategory, type UserRole } from '../types';
import { Link, navigate, useLocation } from '../router';
import { Alert, Button, Field, Spinner } from '../components/ui';
import { useApp } from '../context/AppContext';
import { cn } from '../utils';
import { BrandMark } from '../components/AppShell';
import { LiveQueuePreview } from '../components/LiveQueuePreview';

function errorMessage(err: unknown): string {
  if (err instanceof ApiError && err.status === 429) {
    const wait = err.retryAfter ? ` Try again in ${Math.ceil(err.retryAfter / 60)} min.` : '';
    return `Too many attempts.${wait}`;
  }
  return err instanceof Error ? err.message : 'Something went wrong.';
}

/** Only allow in-app redirects (never an external URL). */
function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/app') ? raw : '/app';
}

function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="bg-aurora-dark relative hidden overflow-hidden bg-forest-950 p-10 text-forest-50 lg:flex lg:flex-col">
        <div className="bg-dots-light pointer-events-none absolute inset-0" aria-hidden />
        <Link to="/" className="relative flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-white">
          <BrandMark /> <span>RePlate <span className="text-lime-300">AI</span></span>
        </Link>
        <LiveQueuePreview dark className="relative my-auto w-full max-w-sm self-center py-10" />
        <div className="relative max-w-md">
          <p className="font-display text-3xl font-extrabold leading-tight tracking-tight text-white">
            Surplus food, collected <span className="text-lime-300">before the deadline.</span>
          </p>
          <ul className="mt-6 space-y-3 text-sm text-forest-100">
            {[
              'Donors post surplus with a pickup deadline and handling details.',
              'Verified NGOs see what is urgent and nearby, and claim it in one tap.',
              'Every step is logged, and impact counts only delivered rescues.'
            ].map((line) => (
              <li key={line} className="flex gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 flex-none text-lime-300" aria-hidden />
                {line}
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <main className="bg-aurora flex flex-col px-5 py-8 sm:px-10">
        <Link to="/" className="mb-10 inline-flex items-center gap-1.5 self-start rounded-full px-1 text-sm font-semibold text-warm-700 hover:text-forest-900">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to home
        </Link>
        <div className="mx-auto w-full max-w-md flex-1">
          <h1 className="text-3xl font-extrabold sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-warm-700">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}

function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={visible ? 'text' : 'password'} className="field-input pr-10" />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-warm-600 hover:text-forest-900"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

// ----------------------------------------------------------------------------- Sign in

export function SignInPage() {
  const { query } = useLocation();
  const { addToast } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const next = safeNext(query.get('next'));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy('password');
    try {
      const session = await auth.login(email.trim(), password);
      addToast('success', `Welcome back, ${session.user.name.split(' ')[0]}`);
      navigate(next, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const demo = async (role: UserRole) => {
    setError(null);
    setBusy(role);
    try {
      await auth.demoLogin(role);
      addToast('info', 'Signed in to a demo account', 'Demo data is shared; anyone can change it.');
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? 'Demo accounts are not enabled on this server.' : errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <AuthLayout title="Sign in" subtitle={<>New to RePlate? <Link to="/register" className="font-semibold text-forest-700 underline-offset-2 hover:underline">Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}
        <Field label="Email" required>
          {(p) => <input {...p} type="email" autoComplete="email" className="field-input" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        <Field label="Password" required>
          {(p) => <PasswordInput {...p} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm font-medium text-forest-700 hover:underline">Forgot password?</Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={busy === 'password'} disabled={!email || !password || Boolean(busy)}>
          Sign in
        </Button>
      </form>

      <section className="mt-10 rounded-2xl border border-dashed border-forest-300 bg-white/70 p-4 backdrop-blur" aria-labelledby="demo-heading">
        <h2 id="demo-heading" className="flex items-center gap-2 text-sm font-bold">
          <span className="rounded-full bg-lime-300 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-forest-950">Try it</span>
          Explore with a demo account
        </h2>
        <p className="mt-1 text-xs text-warm-700">Available on demo deployments only. Demo records are sample data, not real organisations.</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {(['donor', 'ngo', 'admin'] as UserRole[]).map((role) => (
            <Button key={role} variant="secondary" size="sm" loading={busy === role} disabled={Boolean(busy)} onClick={() => demo(role)}>
              {role === 'ngo' ? 'NGO' : role[0].toUpperCase() + role.slice(1)}
            </Button>
          ))}
        </div>
      </section>
    </AuthLayout>
  );
}

// ----------------------------------------------------------------------------- Register

interface NgoFields {
  address: string;
  contact_person: string;
  phone: string;
  capacity: string;
  drivers: string;
  refrigerated: boolean;
  categories: FoodCategory[];
}

export function RegisterPage() {
  const { addToast } = useApp();
  const [role, setRole] = useState<'donor' | 'ngo'>('donor');
  const [form, setForm] = useState({ name: '', email: '', password: '', organization: '' });
  const [ngo, setNgo] = useState<NgoFields>({ address: '', contact_person: '', phone: '', capacity: '200', drivers: '1', refrigerated: false, categories: [...FOOD_CATEGORIES] });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const validate = () => {
    const e: Record<string, string> = {};
    if (form.name.trim().length < 2) e.name = 'Enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = 'Enter a valid email address.';
    if (form.password.length < 8) e.password = 'Use at least 8 characters.';
    if (form.organization.trim().length < 2) e.organization = 'Enter your organisation name.';
    if (role === 'ngo') {
      if (ngo.address.trim().length < 3) e.address = 'Enter your operating address.';
      if (ngo.contact_person.trim().length < 2) e.contact_person = 'Enter a logistics contact.';
      if (ngo.phone.trim().length < 5) e.phone = 'Enter a contact phone number.';
      if (!(Number(ngo.capacity) > 0)) e.capacity = 'Enter meals per day you can handle.';
      if (!ngo.categories.length) e.categories = 'Choose at least one category.';
    }
    return e;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setError(null);
    try {
      await auth.register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role,
        organization: form.organization.trim(),
        ...(role === 'ngo'
          ? {
              ngo: {
                address: ngo.address.trim(),
                contact_person: ngo.contact_person.trim(),
                phone: ngo.phone.trim(),
                capacity_meals_per_day: Number(ngo.capacity),
                active_drivers: Number(ngo.drivers) || 0,
                refrigerated_fleet: ngo.refrigerated,
                accepted_categories: ngo.categories
              }
            }
          : {})
      });
      addToast('success', 'Account created', 'Check your inbox to verify your email address.');
      navigate('/app', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const text = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }))
  });
  const ngoText = (key: 'address' | 'contact_person' | 'phone' | 'capacity' | 'drivers') => ({
    value: ngo[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setNgo((n) => ({ ...n, [key]: e.target.value }))
  });

  return (
    <AuthLayout title="Create your account" subtitle={<>Already registered? <Link to="/signin" className="font-semibold text-forest-700 hover:underline">Sign in</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">I am joining as</legend>
          <div className="grid grid-cols-2 gap-2">
            {([
              ['donor', 'Food donor', 'Restaurants, hotels, grocers'],
              ['ngo', 'NGO / food bank', 'Collect and distribute food']
            ] as const).map(([value, label, hint]) => (
              <label
                key={value}
                className={cn(
                  'cursor-pointer rounded-2xl border-2 p-3.5 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-forest-600',
                  role === value ? 'border-forest-900 bg-lime-100 shadow-glow' : 'border-warm-200 bg-white hover:border-warm-400'
                )}
              >
                <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} className="sr-only" />
                <span className="block text-sm font-semibold">{label}</span>
                <span className="block text-xs text-warm-700">{hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {error && <Alert tone="danger">{error}</Alert>}

        <Field label="Full name" required error={errors.name}>
          {(p) => <input {...p} autoComplete="name" className="field-input" {...text('name')} />}
        </Field>
        <Field label="Work email" required error={errors.email}>
          {(p) => <input {...p} type="email" autoComplete="email" className="field-input" {...text('email')} />}
        </Field>
        <Field label="Password" required error={errors.password} hint="At least 8 characters.">
          {(p) => <PasswordInput {...p} autoComplete="new-password" {...text('password')} />}
        </Field>
        <Field label={role === 'ngo' ? 'NGO name' : 'Business name'} required error={errors.organization}>
          {(p) => <input {...p} autoComplete="organization" className="field-input" {...text('organization')} />}
        </Field>

        {role === 'ngo' && (
          <div className="space-y-4 rounded-2xl border border-warm-200 bg-white p-4">
            <p className="text-sm text-warm-700">
              NGO accounts are reviewed by an administrator before they can accept donations.
            </p>
            <Field label="Operating address" required error={errors.address}>
              {(p) => <input {...p} autoComplete="street-address" className="field-input" {...ngoText('address')} />}
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Logistics contact" required error={errors.contact_person}>
                {(p) => <input {...p} className="field-input" {...ngoText('contact_person')} />}
              </Field>
              <Field label="Phone" required error={errors.phone}>
                {(p) => <input {...p} type="tel" autoComplete="tel" className="field-input" {...ngoText('phone')} />}
              </Field>
              <Field label="Meals per day you can handle" required error={errors.capacity}>
                {(p) => <input {...p} type="number" min="1" className="field-input" {...ngoText('capacity')} />}
              </Field>
              <Field label="Active drivers">
                {(p) => <input {...p} type="number" min="0" className="field-input" {...ngoText('drivers')} />}
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 rounded border-warm-400 text-forest-700" checked={ngo.refrigerated} onChange={(e) => setNgo((n) => ({ ...n, refrigerated: e.target.checked }))} />
              We have refrigerated transport
            </label>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Food we accept</legend>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {FOOD_CATEGORIES.map((c) => (
                  <label key={c} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-warm-400 text-forest-700"
                      checked={ngo.categories.includes(c)}
                      onChange={(e) => setNgo((n) => ({ ...n, categories: e.target.checked ? [...n.categories, c] : n.categories.filter((x) => x !== c) }))}
                    />
                    {c}
                  </label>
                ))}
              </div>
              {errors.categories && <p className="mt-1 text-xs font-medium text-red-700">{errors.categories}</p>}
            </fieldset>
          </div>
        )}

        <Button type="submit" size="lg" className="w-full" loading={busy}>Create account</Button>
      </form>
    </AuthLayout>
  );
}

// ----------------------------------------------------------------------------- Password reset

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setSent(await auth.requestPasswordReset(email.trim()));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Reset your password" subtitle="We'll email you a single-use link that expires in an hour.">
      {sent ? (
        <Alert tone="success" title="Check your inbox">{sent}</Alert>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Email" required>
            {(p) => <input {...p} type="email" autoComplete="email" className="field-input" value={email} onChange={(e) => setEmail(e.target.value)} />}
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!email}>Send reset link</Button>
        </form>
      )}
      <p className="mt-6 text-sm"><Link to="/signin" className="font-semibold text-forest-700 hover:underline">Back to sign in</Link></p>
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const { query } = useLocation();
  const token = query.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mismatch = confirm.length > 0 && confirm !== password;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8 || mismatch) return;
    setBusy(true);
    setError(null);
    try {
      await auth.confirmPasswordReset(token, password);
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Choose a new password" subtitle="This signs you out of every other device.">
      {!token ? (
        <Alert tone="danger">This reset link is incomplete. Request a new one from the sign-in page.</Alert>
      ) : done ? (
        <div className="space-y-4">
          <Alert tone="success" title="Password updated">Sign in with your new password.</Alert>
          <Button onClick={() => navigate('/signin')} className="w-full" size="lg">Go to sign in</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && <Alert tone="danger">{error} <Link to="/forgot-password" className="font-semibold underline">Request a new link</Link></Alert>}
          <Field label="New password" required hint="At least 8 characters." error={password && password.length < 8 ? 'Use at least 8 characters.' : null}>
            {(p) => <PasswordInput {...p} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
          <Field label="Confirm new password" required error={mismatch ? 'Passwords do not match.' : null}>
            {(p) => <PasswordInput {...p} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={busy} disabled={password.length < 8 || mismatch || !confirm}>Update password</Button>
        </form>
      )}
    </AuthLayout>
  );
}

// ----------------------------------------------------------------------------- Email verification

export function VerifyEmailPage() {
  const { query } = useLocation();
  const { session } = useApp();
  const token = query.get('token') ?? '';
  const [state, setState] = useState<'pending' | 'ok' | 'error'>('pending');
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // StrictMode double-invoke would burn the single-use token
    started.current = true;
    if (!token) {
      setState('error');
      setError('This verification link is incomplete.');
      return;
    }
    auth.verifyEmail(token).then(
      () => setState('ok'),
      (err) => {
        setState('error');
        setError(errorMessage(err));
      }
    );
  }, [token]);

  return (
    <AuthLayout title="Email verification">
      {state === 'pending' && <Spinner label="Verifying your email address…" />}
      {state === 'ok' && (
        <div className="space-y-4">
          <Alert tone="success" title="Email verified">Your account is fully activated.</Alert>
          <Button size="lg" className="w-full" icon={<MailCheck className="h-4 w-4" />} onClick={() => navigate(session ? '/app' : '/signin')}>
            {session ? 'Continue to dashboard' : 'Sign in'}
          </Button>
        </div>
      )}
      {state === 'error' && (
        <div className="space-y-4">
          <Alert tone="danger" title="Could not verify">{error} Sign in and request a new link from the banner at the top of your dashboard.</Alert>
          <Button variant="secondary" onClick={() => navigate(session ? '/app' : '/signin')}>{session ? 'Go to dashboard' : 'Sign in'}</Button>
        </div>
      )}
    </AuthLayout>
  );
}
