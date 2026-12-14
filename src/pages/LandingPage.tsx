import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, BellRing, ClipboardCheck, Leaf, MapPinned, ShieldCheck, Timer, Truck } from 'lucide-react';
import { api } from '../services/api';
import { useResource } from '../hooks/useResource';
import { useApp } from '../context/AppContext';
import { Link } from '../router';
import { formatNumber } from '../utils';

function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.4, delay, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}

function LiveNumbers() {
  const impact = useResource(() => api.impactStats(), []);
  if (impact.error) return null;
  const s = impact.data;
  const items = [
    { label: 'meals rescued (est.)', value: s ? formatNumber(s.meals_rescued) : null },
    { label: 'kg of food redistributed', value: s ? formatNumber(s.food_rescued_kg, 0) : null },
    { label: 'of resolved donations rescued', value: s ? `${formatNumber(s.rescue_success_rate, 0)}%` : null }
  ];
  return (
    <div className="mt-12 border-t border-warm-200 pt-6">
      <p className="text-xs font-semibold uppercase tracking-wide text-warm-700">Live from this deployment · completed rescues only</p>
      <dl className="mt-3 grid grid-cols-3 gap-4">
        {items.map((item) => (
          <div key={item.label}>
            <dd className="font-display text-2xl font-bold tabular-nums text-forest-900 sm:text-3xl">
              {item.value ?? <span className="skeleton inline-block h-7 w-16 align-middle" />}
            </dd>
            <dt className="mt-0.5 text-xs text-warm-700 sm:text-sm">{item.label}</dt>
          </div>
        ))}
      </dl>
    </div>
  );
}

const STEPS = [
  { icon: <ClipboardCheck className="h-5 w-5" />, title: 'Donor posts surplus', body: 'What it is, how much, how it is stored, and the latest time it can be collected. Category rules cap the pickup window.' },
  { icon: <BellRing className="h-5 w-5" />, title: 'NGOs see what is urgent', body: 'Verified NGOs get a queue ranked by time left, food type and storage, with matches based on distance, capacity and cold-chain fleet.' },
  { icon: <Truck className="h-5 w-5" />, title: 'Claim, collect, deliver', body: 'One NGO claims it. Double-claims are impossible. Pickup is scheduled, collected and confirmed, with every step logged.' }
];

const PRINCIPLES = [
  { icon: <ShieldCheck className="h-5 w-5" />, title: 'People check food safety, not software', body: 'Scoring helps prioritise pickups. It never declares food safe. Donors document handling, and NGOs inspect at pickup.' },
  { icon: <Timer className="h-5 w-5" />, title: 'Deadlines are enforced', body: 'Donations that pass their deadline expire automatically and disappear from the queue, so nobody drives to collect spoiled food.' },
  { icon: <MapPinned className="h-5 w-5" />, title: 'Transparent matching', body: 'Every match shows its score breakdown and why an NGO is or is not eligible. Nothing is a black box.' }
];

export function LandingPage() {
  const { session } = useApp();
  return (
    <div className="min-h-screen bg-paper">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2 rounded font-display text-lg font-bold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest-700 text-white" aria-hidden><Leaf className="h-4 w-4" /></span>
          RePlate AI
        </Link>
        <nav aria-label="Account" className="flex items-center gap-1 sm:gap-2">
          {session ? (
            <Link to="/app" className="inline-flex h-10 items-center gap-2 rounded-lg bg-forest-700 px-4 text-sm font-semibold text-white hover:bg-forest-800">
              Open dashboard <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          ) : (
            <>
              <Link to="/signin" className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-semibold text-forest-900 hover:bg-forest-50">Sign in</Link>
              <Link to="/register" className="inline-flex h-10 items-center rounded-lg bg-forest-700 px-4 text-sm font-semibold text-white hover:bg-forest-800">Get started</Link>
            </>
          )}
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-20">
          <Reveal className="max-w-3xl">
            <p className="inline-flex items-center gap-2 rounded-full bg-forest-100 px-3 py-1 text-xs font-semibold text-forest-800">
              Food rescue for commercial kitchens and NGOs
            </p>
            <h1 className="mt-5 text-4xl font-bold leading-[1.08] sm:text-6xl">
              Get surplus food to people <span className="text-forest-700">before the deadline.</span>
            </h1>
            <p className="mt-5 max-w-2xl text-lg text-warm-800">
              RePlate connects restaurants, hotels and grocers that have good food left over with verified NGOs nearby,
              ranks pickups by urgency, and tracks every rescue from post to delivery.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={session ? '/app' : '/register'} className="inline-flex h-12 items-center gap-2 rounded-lg bg-forest-700 px-5 font-semibold text-white hover:bg-forest-800">
                {session ? 'Go to your dashboard' : 'Create a free account'} <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              {!session && (
                <Link to="/signin" className="inline-flex h-12 items-center rounded-lg border border-warm-300 bg-white px-5 font-semibold text-forest-900 hover:bg-warm-50">
                  Sign in
                </Link>
              )}
            </div>
            <LiveNumbers />
          </Reveal>
        </section>

        <section className="border-y border-warm-200 bg-white" aria-labelledby="how-heading">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <h2 id="how-heading" className="text-2xl font-bold sm:text-3xl">How a rescue works</h2>
            <ol className="mt-10 grid gap-8 md:grid-cols-3">
              {STEPS.map((step, i) => (
                <Reveal key={step.title} delay={i * 0.08}>
                  <li className="list-none">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-forest-50 text-forest-700" aria-hidden>{step.icon}</span>
                      <span className="font-mono text-sm text-warm-600">0{i + 1}</span>
                    </div>
                    <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-warm-800">{step.body}</p>
                  </li>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="principles-heading">
          <h2 id="principles-heading" className="text-2xl font-bold sm:text-3xl">Built to be trusted</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {PRINCIPLES.map((p, i) => (
              <Reveal key={p.title} delay={i * 0.08} className="card p-6">
                <span className="text-forest-700" aria-hidden>{p.icon}</span>
                <h3 className="mt-3 text-base font-semibold">{p.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-warm-800">{p.body}</p>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-forest-900 p-8 text-white sm:flex-row sm:items-center sm:p-10">
            <div>
              <h2 className="text-2xl font-bold text-white">Have surplus today? Run a food bank?</h2>
              <p className="mt-2 text-forest-100">Donor accounts are ready immediately. NGOs are verified by an administrator before they can claim food.</p>
            </div>
            <Link to={session ? '/app' : '/register'} className="inline-flex h-12 flex-none items-center gap-2 rounded-lg bg-white px-5 font-semibold text-forest-900 hover:bg-forest-50">
              {session ? 'Open dashboard' : 'Join RePlate'} <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-warm-200">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-warm-700 sm:flex-row sm:justify-between sm:px-6">
          <span>© {new Date().getFullYear()} RePlate AI</span>
          <span>Urgency and matching are rule-based and explainable. Food safety is always checked by people.</span>
        </div>
      </footer>
    </div>
  );
}
