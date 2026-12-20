import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Clock3, PackageOpen, Table2, Timer, TrendingUp } from 'lucide-react';
import { api, type AdminAnalytics, type AnalyticsRow } from '../services/api';
import { useResource } from '../hooks/useResource';
import { Card, CardHeader, ErrorState, PageHeader, SkeletonRows, Stat } from '../components/ui';
import { NumberTicker } from '../components/NumberTicker';
import { Link } from '../router';
import { cn, formatNumber } from '../utils';

// Validated categorical slots (dataviz validator: all pairs pass CVD + normal-vision checks on white).
// Orange and aqua are under 3:1 contrast, so every value is also printed and a table view exists.
const SERIES = {
  posted: { label: 'Posted', color: '#257de0' },
  delivered: { label: 'Delivered', color: '#00b894' },
  failed: { label: 'Expired or refused', color: '#f47230' }
} as const;
const STACK = {
  delivered: { label: 'Delivered', color: SERIES.delivered.color },
  failed: { label: 'Expired or refused', color: SERIES.failed.color },
  open: { label: 'Open / in progress', color: SERIES.posted.color }
} as const;

const WINDOWS = [7, 30, 90] as const;

function minutes(m: number | null) {
  if (m === null) return '—';
  if (m < 1) return 'under 1 min';
  if (m < 60) return `${Math.round(m)} min`;
  return `${(m / 60).toFixed(1)} h`;
}

export function AnalyticsPage() {
  const [days, setDays] = useState<(typeof WINDOWS)[number]>(30);
  const data = useResource(() => api.adminAnalytics(days), [days], { pollMs: 120_000, live: true });
  const forecast = useResource(() => api.forecast(), [], {});
  const anomalies = useResource(() => api.anomalies(), [], { pollMs: 300_000, live: true });
  const a = data.data;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Analytics"
        description="Counts come straight from the database. Impact is split by how certain it is."
        actions={
          <div role="group" aria-label="Time window" className="inline-flex rounded-lg border border-warm-200 bg-white p-0.5">
            {WINDOWS.map((w) => (
              <button key={w} onClick={() => setDays(w)} aria-pressed={days === w}
                className={cn('rounded-md px-3 py-1.5 text-sm font-medium transition-colors', days === w ? 'bg-forest-700 text-white' : 'text-warm-700 hover:bg-warm-100')}>
                {w} days
              </button>
            ))}
          </div>
        }
      />

      {data.error ? <ErrorState error={data.error} onRetry={data.reload} /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat loading={!a} label="Posted" value={a ? <NumberTicker value={a.totals.posted} /> : '—'} icon={<PackageOpen className="h-4 w-4" />} />
            <Stat loading={!a} label="Delivered" value={a ? <NumberTicker value={a.totals.delivered} /> : '—'} icon={<CheckCircle2 className="h-4 w-4" />} />
            <Stat loading={!a} label="Success rate" value={a?.totals.success_rate == null ? '—' : <NumberTicker value={Math.round(a.totals.success_rate * 100)} suffix="%" />}
              hint="Delivered ÷ (delivered + expired + refused)" icon={<TrendingUp className="h-4 w-4" />} />
            <Stat loading={!a} label="Time to accept" value={a ? minutes(a.timing.median_minutes_to_accept) : '—'}
              hint={a ? `Median of ${a.timing.samples.accepted}` : undefined} icon={<Clock3 className="h-4 w-4" />} />
            <Stat loading={!a} label="Accept → delivered" value={a ? minutes(a.timing.median_minutes_accept_to_delivered) : '—'}
              hint={a ? `Median of ${a.timing.samples.delivered}` : undefined} icon={<Timer className="h-4 w-4" />} />
          </div>

          <Card>
            <CardHeader title="Daily activity" description="Posted by the day it was listed; outcomes by the day they happened." />
            <div className="px-5 pb-5">{a ? <TrendChart daily={a.daily} /> : <SkeletonRows rows={4} />}</div>
          </Card>

          {a && <ImpactCards impact={a.impact} />}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="By category" />
              <div className="px-5 pb-5">{a ? <StackedBars rows={a.by_category} /> : <SkeletonRows rows={4} />}</div>
            </Card>
            <Card>
              <CardHeader title="By area" description="Pickup area as typed by donors (top 15)." />
              <div className="px-5 pb-5">{a ? <StackedBars rows={a.by_area} /> : <SkeletonRows rows={4} />}</div>
            </Card>
          </div>
        </>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Next 7 days (forecast)" description="Same-weekday average of the last 4 weeks. Statistics, not AI." />
          <div className="px-5 pb-5">
            {!forecast.data ? <SkeletonRows rows={3} /> : forecast.data.status !== 'ok' ? (
              <p className="rounded-lg bg-warm-50 p-4 text-sm text-warm-800">
                <strong>Not enough history yet.</strong> {forecast.data.message} Currently {forecast.data.days_of_history} days
                {forecast.data.donations_in_history !== undefined && ` and ${forecast.data.donations_in_history} donations`}. No forecast is shown rather than a guess.
              </p>
            ) : (
              <>
                <ul className="grid grid-cols-7 gap-1.5">
                  {forecast.data.forecast!.map((f) => (
                    <li key={f.date} className="rounded-lg bg-warm-50 p-2 text-center">
                      <span className="block text-xs text-warm-700">{new Date(f.date + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short' })}</span>
                      <span className="block font-display text-lg font-semibold tabular-nums text-forest-950">{f.expected_donations ?? '—'}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-warm-700">
                  Back-test: off by {forecast.data.backtest!.mean_absolute_error} donations/day on average over the last {forecast.data.backtest!.days} days.
                </p>
              </>
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="Worth a second look" description="Rule-based flags from the last 7 days. A flag is a prompt to check, not a verdict." />
          <div className="px-5 pb-5">
            {!anomalies.data ? <SkeletonRows rows={3} /> : anomalies.data.flags.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-warm-700"><CheckCircle2 className="h-4 w-4 text-forest-700" aria-hidden /> Nothing flagged.</p>
            ) : (
              <ul className="divide-y divide-warm-100">
                {anomalies.data.flags.slice(0, 8).map((f, i) => (
                  <li key={`${f.donation_id}-${f.rule}-${i}`} className="flex gap-3 py-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 flex-none text-amber-600" aria-hidden />
                    <div className="min-w-0 text-sm">
                      <Link to={`/app/donations/${f.donation_id}`} className="font-semibold text-forest-900 hover:underline">{f.food_name}</Link>
                      <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-900">{f.rule.replace(/_/g, ' ')}</span>
                      <p className="text-warm-700">{f.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function ImpactCards({ impact }: { impact: AdminAnalytics['impact'] }) {
  const items = [
    { title: 'Delivered food', value: `${formatNumber(impact.delivered.food_kg, 1)} kg`, sub: `${formatNumber(impact.delivered.meals)} meals · ${formatNumber(impact.delivered.co2e_kg, 1)} kg CO₂e`, basis: impact.delivered.basis, tone: 'border-forest-300 bg-forest-50' },
    { title: 'People served (reported)', value: formatNumber(impact.reported_recipients.people), sub: `${impact.reported_recipients.deliveries_reporting} of ${impact.reported_recipients.deliveries_total} deliveries reported a number`, basis: impact.reported_recipients.basis, tone: 'border-sky-200 bg-sky-50' },
    { title: 'Still in the pipeline (estimate)', value: `≈ ${formatNumber(impact.pipeline_estimate.meals)} meals`, sub: 'Not rescued yet', basis: impact.pipeline_estimate.basis, tone: 'border-dashed border-warm-300 bg-white' }
  ];
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {items.map((it, i) => (
        <motion.div key={it.title} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
          className={cn('rounded-xl border p-4', it.tone)}>
          <p className="text-sm font-medium text-warm-800">{it.title}</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-forest-950">{it.value}</p>
          <p className="text-sm text-warm-700">{it.sub}</p>
          <p className="mt-2 text-xs text-warm-600">{it.basis}</p>
        </motion.div>
      ))}
    </div>
  );
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-warm-800">
      {items.map((s) => (
        <li key={s.label} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} aria-hidden />{s.label}</li>
      ))}
    </ul>
  );
}

function TrendChart({ daily }: { daily: AdminAnalytics['daily'] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const W = 720, H = 220, P = { l: 32, r: 12, t: 12, b: 24 };
  const keys = ['posted', 'delivered', 'failed'] as const;
  const max = Math.max(1, ...daily.flatMap((d) => keys.map((k) => d[k])));
  const niceMax = max <= 4 ? 4 : max <= 10 ? 10 : Math.ceil(max / 10) * 10;
  const x = (i: number) => P.l + (daily.length <= 1 ? 0 : (i * (W - P.l - P.r)) / (daily.length - 1));
  const y = (v: number) => H - P.b - (v / niceMax) * (H - P.t - P.b);
  const ticks = useMemo(() => [0, niceMax / 2, niceMax].map((t) => Math.round(t)), [niceMax]);
  const labelEvery = Math.ceil(daily.length / 6);
  const fmtDay = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <Legend items={keys.map((k) => SERIES[k])} />
        <button onClick={() => setTable((t) => !t)} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-forest-700 hover:bg-forest-50" aria-pressed={table}>
          <Table2 className="h-3.5 w-3.5" aria-hidden /> {table ? 'Show chart' : 'Show table'}
        </button>
      </div>
      {table ? (
        <div className="max-h-72 overflow-auto rounded-lg border border-warm-200">
          <table className="w-full text-sm tabular-nums">
            <thead className="sticky top-0 bg-warm-50 text-left text-xs text-warm-700"><tr><th className="px-3 py-2">Day</th>{keys.map((k) => <th key={k} className="px-3 py-2 text-right">{SERIES[k].label}</th>)}</tr></thead>
            <tbody className="divide-y divide-warm-100">{daily.map((d) => <tr key={d.date}><td className="px-3 py-1.5">{fmtDay(d.date)}</td>{keys.map((k) => <td key={k} className="px-3 py-1.5 text-right">{d[k]}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-56 w-full" role="img" aria-label="Daily posted, delivered and failed donations"
            onMouseLeave={() => setHover(null)}
            onMouseMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const px = ((e.clientX - r.left) / r.width) * W;
              const i = Math.round(((px - P.l) / (W - P.l - P.r)) * (daily.length - 1));
              setHover(Math.max(0, Math.min(daily.length - 1, i)));
            }}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="#ece9e2" strokeWidth={1} />
                <text x={P.l - 6} y={y(t) + 4} textAnchor="end" className="fill-warm-600 text-[10px]">{t}</text>
              </g>
            ))}
            {daily.map((d, i) => i % labelEvery === 0 && (
              <text key={d.date} x={x(i)} y={H - 6} textAnchor="middle" className="fill-warm-600 text-[10px]">{fmtDay(d.date)}</text>
            ))}
            {keys.map((k) => (
              <motion.path key={k + daily.length} d={daily.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d[k])}`).join(' ')}
                fill="none" stroke={SERIES[k].color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
                initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, ease: 'easeOut' }} />
            ))}
            {hover !== null && (
              <g>
                <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="#a8a29e" strokeWidth={1} strokeDasharray="3 3" />
                {keys.map((k) => <circle key={k} cx={x(hover)} cy={y(daily[hover][k])} r={4} fill={SERIES[k].color} stroke="#fff" strokeWidth={2} />)}
              </g>
            )}
          </svg>
          {hover !== null && (
            <div className="pointer-events-none absolute top-0 rounded-lg border border-warm-200 bg-white px-3 py-2 text-xs shadow-raised"
              style={{ left: `clamp(0px, calc(${(x(hover) / W) * 100}% - 70px), calc(100% - 150px))` }}>
              <p className="font-semibold text-forest-950">{fmtDay(daily[hover].date)}</p>
              {keys.map((k) => (
                <p key={k} className="flex items-center justify-between gap-4 text-warm-800">
                  <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: SERIES[k].color }} />{SERIES[k].label}</span>
                  <span className="font-semibold tabular-nums">{daily[hover][k]}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StackedBars({ rows }: { rows: AnalyticsRow[] }) {
  const [hover, setHover] = useState<string | null>(null);
  if (!rows.length) return <p className="text-sm text-warm-700">No donations in this window.</p>;
  const max = Math.max(...rows.map((r) => r.delivered + r.failed + r.open), 1);
  const parts = ['delivered', 'failed', 'open'] as const;
  return (
    <div>
      <Legend items={parts.map((p) => STACK[p])} />
      <ul className="mt-3 space-y-2.5">
        {rows.map((r, ri) => (
          <li key={r.name}>
            <div className="mb-1 flex justify-between text-xs"><span className="truncate font-medium text-forest-950">{r.name}</span><span className="tabular-nums text-warm-700">{r.posted} posted</span></div>
            <div className="flex h-3 gap-[2px]" style={{ width: `${Math.max(4, ((r.delivered + r.failed + r.open) / max) * 100)}%` }}>
              {parts.filter((p) => r[p] > 0).map((p, i, arr) => {
                const id = `${r.name}-${p}`;
                return (
                  <motion.div key={p} title={`${STACK[p].label}: ${r[p]}`} onMouseEnter={() => setHover(id)} onMouseLeave={() => setHover(null)}
                    initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.5, delay: ri * 0.03 }}
                    className={cn('relative h-full origin-left', i === 0 && 'rounded-l', i === arr.length - 1 && 'rounded-r')}
                    style={{ flexGrow: r[p], background: STACK[p].color, opacity: hover && hover !== id ? 0.55 : 1 }}>
                    {hover === id && (
                      <span className="absolute -top-7 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded bg-forest-950 px-1.5 py-0.5 text-[11px] text-white">
                        {STACK[p].label}: {r[p]}
                      </span>
                    )}
                  </motion.div>
                );
              })}
            </div>
            <p className="mt-0.5 text-[11px] tabular-nums text-warm-600">
              {r.delivered} delivered · {r.failed} expired/refused · {r.open} open{r.cancelled ? ` · ${r.cancelled} cancelled` : ''}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
