import React, { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { ArrowRight, BadgeCheck, BellRing, ClipboardCheck, MapPinned, ShieldCheck, Timer, Truck } from 'lucide-react';
import { api } from '../services/api';
import { useResource } from '../hooks/useResource';
import { useApp } from '../context/AppContext';
import { Link } from '../router';
import { NumberTicker } from '../components/NumberTicker';
import { LiveQueuePreview } from '../components/LiveQueuePreview';
import { BrandMark } from '../components/AppShell';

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
  // Refreshes when a rescue changes state (or every minute without a live connection),
  // and the tickers glide from the old figure to the new one.
  const impact = useResource(() => api.impactStats(), [], { live: true, pollMs: 60_000 });
  if (impact.error) return null;
  const s = impact.data;
  const items = [
    { label: 'meals rescued (est.)', value: s?.meals_rescued },
    { label: 'kg of food redistributed', value: s?.food_rescued_kg },
    { label: 'of resolved donations rescued', value: s?.rescue_success_rate, suffix: '%' }
  ];
  return (
    <div className="mt-12 border-t border-warm-200 pt-6">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-warm-700">
        <span className="relative flex h-2 w-2" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime-400 opacity-70 motion-reduce:animate-none" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-lime-500" />
        </span>
        Live from this deployment · delivered rescues only
      </p>
      <dl className="mt-3 grid grid-cols-3 gap-4">
        {items.map((item) => (
          <div key={item.label}>
            <dd className="font-display text-3xl font-extrabold tracking-tight tabular-nums text-forest-950 sm:text-4xl">
              {item.value === undefined
                ? <span className="skeleton inline-block h-7 w-16 align-middle" />
                : <NumberTicker value={item.value} suffix={item.suffix} />}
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
  { icon: <Truck className="h-5 w-5" />, title: 'Claim and collect', body: 'One NGO claims it, and double-claims are impossible. Pickup is scheduled, and the NGO inspects the food when it collects it.' },
  { icon: <BadgeCheck className="h-5 w-5" />, title: 'Delivery confirmed, impact counted', body: 'The NGO confirms delivery. Every step is logged, and impact figures only ever count confirmed deliveries.' }
];

/**
 * Vertical rail timeline. Structure adapted from 21st.dev "Vertical How It Works Timeline"
 * (https://21st.dev/@ln-dev7/components/how-it-works-02): numbered nodes on a rail, one card per step.
 * Added: the rail fills in forest green as the section scrolls past.
 */
function RescueSteps() {
  const ref = useRef<HTMLOListElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 80%', 'end 55%'] });
  const fill = useSpring(scrollYProgress, { stiffness: 120, damping: 30, restDelta: 0.001 });
  return (
    <ol ref={ref} className="relative flex flex-col gap-5 pl-14 sm:pl-16">
      <span className="absolute bottom-6 left-[19px] top-6 w-0.5 rounded-full bg-warm-200 sm:left-[23px]" aria-hidden />
      <motion.span
        className="absolute bottom-6 left-[19px] top-6 w-0.5 origin-top rounded-full bg-forest-900 sm:left-[23px]"
        style={{ scaleY: reduceMotion ? 1 : fill }}
        aria-hidden
      />
      {STEPS.map((step, i) => (
        <motion.li
          key={step.title}
          className="relative"
          initial={reduceMotion ? false : { opacity: 0, x: 16 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.45, delay: i * 0.05, ease: 'easeOut' }}
        >
          <span
            className="absolute -left-14 top-4 grid h-10 w-10 place-items-center rounded-full border-2 border-forest-900 bg-lime-300 font-mono text-xs font-bold text-forest-950 shadow-glow sm:-left-16 sm:h-12 sm:w-12"
            aria-hidden
          >
            {String(i + 1).padStart(2, '0')}
          </span>
          <div className="card-hover flex items-start gap-4 rounded-2xl border border-warm-200 bg-paper p-4 sm:p-5">
            <span className="grid h-10 w-10 flex-none place-items-center rounded-lg bg-forest-50 text-forest-700" aria-hidden>{step.icon}</span>
            <div>
              <h3 className="text-base font-semibold sm:text-lg"><span className="sr-only">Step {i + 1}: </span>{step.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-warm-800">{step.body}</p>
            </div>
          </div>
        </motion.li>
      ))}
    </ol>
  );
}

const PRINCIPLES = [
  { icon: <ShieldCheck className="h-5 w-5" />, title: 'People check food safety, not software', body: 'Scoring helps prioritise pickups. It never declares food safe. Donors document handling, and NGOs inspect at pickup.' },
  { icon: <Timer className="h-5 w-5" />, title: 'Deadlines are enforced', body: 'Donations that pass their deadline expire automatically and disappear from the queue, so nobody drives to collect spoiled food.' },
  { icon: <MapPinned className="h-5 w-5" />, title: 'Transparent matching', body: 'Every match shows its score breakdown and why an NGO is or is not eligible. Nothing is a black box.' }
];

export function LandingPage() {
  const { session } = useApp();
  return (
    <div className="relative min-h-screen overflow-x-clip bg-paper">
      <div className="bg-aurora pointer-events-none absolute inset-x-0 top-0 h-[46rem]" aria-hidden />
      <header className="relative mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 rounded font-display text-lg font-extrabold tracking-tight">
          <BrandMark />
          <span>RePlate <span className="text-forest-600">AI</span></span>
        </Link>
        <nav aria-label="Account" className="flex items-center gap-1 sm:gap-2">
          {session ? (
            <Link to="/app" className="inline-flex h-10 items-center gap-2 rounded-full bg-forest-900 px-5 text-sm font-semibold text-white transition hover:bg-forest-800">
              Open dashboard <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          ) : (
            <>
              <Link to="/signin" className="inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold text-forest-900 transition hover:bg-white/70">Sign in</Link>
              <Link to="/register" className="inline-flex h-10 items-center rounded-full bg-forest-900 px-5 text-sm font-semibold text-white transition hover:bg-forest-800">Get started</Link>
            </>
          )}
        </nav>
      </header>

      <main className="relative">
        <section className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-12 px-4 pb-20 pt-10 sm:px-6 sm:pt-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <Reveal>
            <p className="inline-flex items-center gap-2 rounded-full border border-forest-200 bg-white/70 px-3 py-1 text-xs font-semibold text-forest-800 backdrop-blur">
              <span className="h-2 w-2 rounded-full bg-lime-500" aria-hidden />
              Food rescue for commercial kitchens and NGOs
            </p>
            <h1 className="mt-6 text-[2.75rem] font-extrabold leading-[1.04] sm:text-6xl">
              Good food shouldn't hit the bin. <span className="text-marker">Rescue it in time.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-warm-800">
              RePlate connects restaurants, hotels and grocers that have good food left over with verified NGOs nearby,
              ranks pickups by urgency, and tracks every rescue from post to delivery.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={session ? '/app' : '/register'} className="group inline-flex h-12 items-center gap-2 rounded-full bg-lime-300 px-6 font-bold text-forest-950 shadow-glow transition hover:bg-lime-400">
                {session ? 'Go to your dashboard' : 'Create a free account'} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
              {!session && (
                <Link to="/signin" className="inline-flex h-12 items-center rounded-full border border-warm-300 bg-white px-6 font-semibold text-forest-900 transition hover:border-forest-300">
                  Sign in
                </Link>
              )}
            </div>
            <LiveNumbers />
          </Reveal>
          <Reveal delay={0.15} className="relative">
            <div className="bg-dots absolute -inset-3 -z-10 rounded-[2rem] sm:-inset-6" aria-hidden />
            <div className="motion-safe:animate-float">
              <LiveQueuePreview />
            </div>
          </Reveal>
        </section>


        <section className="border-y border-warm-200 bg-white" aria-labelledby="how-heading">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-16 md:py-24">
            <div className="md:sticky md:top-24 md:self-start">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-forest-600">How it works</p>
              <h2 id="how-heading" className="mt-2 text-3xl font-extrabold sm:text-5xl">From surplus to <span className="text-marker">served</span>.</h2>
              <p className="mt-4 max-w-md text-warm-800">
                Four steps from a kitchen's surplus to a delivered meal, each one logged so donors and NGOs can see exactly where food is.
              </p>
            </div>
            <RescueSteps />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="principles-heading">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-forest-600">Principles</p>
          <h2 id="principles-heading" className="mt-2 text-3xl font-extrabold sm:text-5xl">Built to be trusted.</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {PRINCIPLES.map((p, i) => (
              <Reveal key={p.title} delay={i * 0.08} className="card card-hover p-6">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-lime-200 text-forest-900" aria-hidden>{p.icon}</span>
                <h3 className="mt-4 text-lg font-bold">{p.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-warm-800">{p.body}</p>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="bg-aurora-dark relative flex flex-col items-start justify-between gap-6 overflow-hidden rounded-[2rem] bg-forest-950 p-8 text-white sm:flex-row sm:items-center sm:p-12">
            <div className="bg-dots-light pointer-events-none absolute inset-0" aria-hidden />
            <div className="relative">
              <h2 className="text-3xl font-extrabold text-white sm:text-4xl">Have surplus today? <span className="text-lime-300">Run a food bank?</span></h2>
              <p className="mt-3 max-w-xl text-forest-100">Donor accounts are ready immediately. NGOs are verified by an administrator before they can claim food.</p>
            </div>
            <Link to={session ? '/app' : '/register'} className="relative inline-flex h-12 flex-none items-center gap-2 rounded-full bg-lime-300 px-6 font-bold text-forest-950 shadow-glow transition hover:bg-lime-400">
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
