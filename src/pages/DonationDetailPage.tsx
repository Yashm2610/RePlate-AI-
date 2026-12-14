import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, CalendarClock, CheckCircle2, MapPin, PackageCheck, Pencil, Phone, ShieldAlert, Thermometer, Truck, XCircle } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { useResource } from '../hooks/useResource';
import { useDonationActions } from '../hooks/useDonationActions';
import type { Donation } from '../types';
import { Alert, Badge, Button, Card, CardHeader, ErrorState, Modal, SkeletonRows, Spinner } from '../components/ui';
import { DeadlineText, StatusBadge, UrgencyBadge, WorkflowProgress } from '../components/donation';
import { SchedulePickupModal } from '../components/SchedulePickupModal';
import { DonationFormModal } from '../components/DonationFormModal';
import { cn, formatDateTime, formatNumber, formatRelative, STATUS_META, TEMPERATURE_LABEL } from '../utils';

function goBack() {
  if (window.history.length > 1) window.history.back();
  else window.location.hash = '#/app';
}

export function DonationDetailPage({ id }: { id: string }) {
  const { user, role } = useApp();
  const donation = useResource(() => api.getDonation(id), [id], { pollMs: 30_000 });
  const history = useResource(() => api.getHistory(id), [id, donation.data?.status]);
  const isActive = donation.data && ['available', 'accepted', 'pickup_scheduled'].includes(donation.data.status);
  const analysis = useResource(() => api.getAnalysis(id), [id]);
  const showMatches = role !== 'donor' && donation.data?.status === 'available';
  const matches = useResource(() => (showMatches ? api.getMatches(id) : Promise.resolve([])), [id, showMatches]);

  const [scheduling, setScheduling] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const actions = useDonationActions((updated) => updated && donation.setData(() => updated));

  if (donation.error && !donation.data) return <ErrorState error={donation.error} onRetry={donation.reload} title="Could not load this donation" />;
  if (!donation.data) return <SkeletonRows rows={3} />;
  const d = donation.data;

  const isOwner = role === 'donor' && d.donor_id === user?.id;
  const isClaimer = role === 'ngo' && d.claimed_by_ngo?.id === user?.ngo_id;
  const canCancel = (isOwner || role === 'admin') && ['available', 'accepted', 'pickup_scheduled'].includes(d.status);

  const primaryActions = (
    <div className="flex flex-wrap gap-2">
      {role === 'ngo' && d.status === 'available' && (
        <Button icon={<PackageCheck className="h-4 w-4" />} loading={actions.isPending('accept', d.id)} disabled={Boolean(actions.pending)} onClick={() => actions.accept(d)}>Accept donation</Button>
      )}
      {(isClaimer || role === 'admin') && (d.status === 'accepted' || d.status === 'pickup_scheduled') && (
        <>
          <Button variant={d.status === 'accepted' ? 'primary' : 'secondary'} icon={<CalendarClock className="h-4 w-4" />} disabled={Boolean(actions.pending)} onClick={() => setScheduling(true)}>
            {d.status === 'accepted' ? 'Schedule pickup' : 'Reschedule'}
          </Button>
          <Button variant={d.status === 'pickup_scheduled' ? 'primary' : 'secondary'} icon={<Truck className="h-4 w-4" />} loading={actions.isPending('collected', d.id)} disabled={Boolean(actions.pending)} onClick={() => actions.markCollected(d)}>
            Mark collected
          </Button>
        </>
      )}
      {(isClaimer || role === 'admin') && d.status === 'collected' && (
        <Button icon={<CheckCircle2 className="h-4 w-4" />} loading={actions.isPending('completed', d.id)} disabled={Boolean(actions.pending)} onClick={() => actions.markCompleted(d)}>Confirm delivered</Button>
      )}
      {isOwner && d.status === 'available' && (
        <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditing(true)}>Edit</Button>
      )}
      {canCancel && (
        <Button variant="danger" icon={<XCircle className="h-4 w-4" />} onClick={() => setConfirmCancel(true)}>Cancel donation</Button>
      )}
    </div>
  );

  return (
    <>
      <button onClick={goBack} className="mb-4 inline-flex items-center gap-1.5 rounded text-sm font-medium text-warm-700 hover:text-forest-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back
      </button>

      <header className="mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={d.status} />
          {isActive && <UrgencyBadge urgency={d.urgency} />}
          <span className="font-mono text-xs text-warm-600">{d.id}</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{d.food_name}</h1>
        <p className="mt-1 text-sm text-warm-700">
          {formatNumber(d.quantity, 1)} {d.unit} · {d.category} · posted by {d.donor_name} {formatRelative(d.created_at)}
        </p>
        <div className="mt-4">{primaryActions}</div>
      </header>

      <Card className="mb-6 p-5">
        <WorkflowProgress status={d.status} />
        <p className="mt-3 text-sm text-warm-700">{STATUS_META[d.status].description}.</p>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card as="section">
            <CardHeader title="Pickup" />
            <dl className="grid grid-cols-1 gap-4 p-5 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-warm-700">Deadline</dt>
                <dd className="mt-0.5 font-medium">{formatDateTime(d.pickup_deadline)}</dd>
                <dd className="mt-0.5 text-xs"><DeadlineText donation={d} /></dd>
              </div>
              <div>
                <dt className="text-warm-700">Address</dt>
                <dd className="mt-0.5 flex items-start gap-1.5 font-medium"><MapPin className="mt-0.5 h-4 w-4 flex-none text-warm-600" aria-hidden />{d.pickup_location}{d.pickup_area && `, ${d.pickup_area}`}</dd>
              </div>
              <div>
                <dt className="text-warm-700">Storage</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 font-medium"><Thermometer className="h-4 w-4 text-warm-600" aria-hidden />{TEMPERATURE_LABEL[d.temperature_requirement]}</dd>
              </div>
              <div>
                <dt className="text-warm-700">Estimated meals</dt>
                <dd className="mt-0.5 font-medium">≈ {formatNumber(d.estimated_meals)} <span className="font-normal text-warm-700">(rule-of-thumb estimate)</span></dd>
              </div>
              {d.claimed_by_ngo && (
                <div className="sm:col-span-2 rounded-lg bg-forest-50 p-4">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-forest-700">Collecting NGO</dt>
                  <dd className="mt-1 font-semibold">{d.claimed_by_ngo.name}</dd>
                  <dd className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-warm-800">
                    <span>{d.claimed_by_ngo.contactPerson}</span>
                    <a href={`tel:${d.claimed_by_ngo.phone}`} className="inline-flex items-center gap-1 font-medium text-forest-700 hover:underline"><Phone className="h-3.5 w-3.5" aria-hidden />{d.claimed_by_ngo.phone}</a>
                    {d.claimed_by_ngo.pickupTime && <span>Pickup {formatDateTime(d.claimed_by_ngo.pickupTime)}</span>}
                    {d.claimed_by_ngo.fleetAssigned && <span>{d.claimed_by_ngo.fleetAssigned}</span>}
                  </dd>
                </div>
              )}
            </dl>
            {(d.storage_information || d.description) && (
              <div className="space-y-3 border-t border-warm-100 p-5 text-sm">
                {d.storage_information && <div><h3 className="font-semibold">Storage & handling (from donor)</h3><p className="mt-1 whitespace-pre-line text-warm-800">{d.storage_information}</p></div>}
                {d.description && <div><h3 className="font-semibold">Notes</h3><p className="mt-1 whitespace-pre-line text-warm-800">{d.description}</p></div>}
              </div>
            )}
          </Card>

          {showMatches && (
            <Card as="section">
              <CardHeader title="NGO matches" description="Ranked by distance, accepted categories, remaining capacity today and fleet fit." />
              {matches.loading && !matches.data ? (
                <div className="p-5"><Spinner label="Ranking NGOs" /></div>
              ) : matches.error ? (
                <div className="p-5"><ErrorState error={matches.error} onRetry={matches.reload} /></div>
              ) : (matches.data ?? []).length === 0 ? (
                <p className="p-5 text-sm text-warm-700">No NGOs to rank.</p>
              ) : (
                <ol className="divide-y divide-warm-100">
                  {matches.data!.slice(0, 6).map((m, i) => (
                    <li key={m.ngo_id} className={cn('px-5 py-3', !m.eligible && 'opacity-70')}>
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{i + 1}. {m.ngo_name} {m.is_recommended && <Badge tone="success" className="ml-1">Recommended</Badge>}</p>
                          <p className="text-xs text-warm-700">
                            {m.distance_km !== null ? `${formatNumber(m.distance_km, 1)} km${m.distance_source === 'donor_reported' ? ' (donor-reported)' : ''}` : 'Distance unknown'}
                            {m.eta_minutes !== null && ` · ETA ~${m.eta_minutes} min`} · {formatNumber(m.remaining_capacity_meals)} meals capacity left today
                          </p>
                        </div>
                        <span className="flex-none font-display text-lg font-bold tabular-nums" aria-label={`Match score ${m.match_score} of 100`}>{m.match_score}</span>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-warm-100" aria-hidden>
                        <motion.div className="h-full rounded-full bg-forest-600" initial={{ width: 0 }} animate={{ width: `${m.match_score}%` }} transition={{ duration: 0.5 }} />
                      </div>
                      {!m.eligible && m.ineligibility_reasons.length > 0 && <p className="mt-1.5 text-xs text-amber-800">{m.ineligibility_reasons.join(' · ')}</p>}
                    </li>
                  ))}
                </ol>
              )}
              {matches.data?.[0] && <p className="border-t border-warm-100 px-5 py-3 text-xs text-warm-700">Source: {matches.data[0].source}</p>}
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card as="section">
            <CardHeader title="Food-safety checklist" description="Rule-based guidance. It does not verify that food is safe." />
            <div className="space-y-4 p-5 text-sm">
              {analysis.loading && !analysis.data ? (
                <Spinner label="Analysing" />
              ) : analysis.error ? (
                <ErrorState error={analysis.error} onRetry={analysis.reload} />
              ) : analysis.data ? (
                <>
                  {analysis.data.safety_warnings.length > 0 && (
                    <Alert tone="warning" title="Warnings">
                      <ul className="list-disc space-y-0.5 pl-4">{analysis.data.safety_warnings.map((w) => <li key={w}>{w}</li>)}</ul>
                    </Alert>
                  )}
                  {isActive && (
                    <div>
                      <h3 className="font-semibold">Timing</h3>
                      <p className="mt-1 text-warm-800">{analysis.data.recommended_timeframe}. {analysis.data.explanation}</p>
                    </div>
                  )}
                  {analysis.data.handling_considerations.length > 0 && (
                    <div>
                      <h3 className="font-semibold">Handling</h3>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-warm-800">{analysis.data.handling_considerations.map((h) => <li key={h}>{h}</li>)}</ul>
                    </div>
                  )}
                  <p className="flex items-start gap-1.5 border-t border-warm-100 pt-3 text-xs text-warm-700">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 flex-none" aria-hidden />
                    Inspect temperature, packaging and smell at pickup. Refuse food that fails inspection. Source: {analysis.data.source}.
                  </p>
                </>
              ) : null}
            </div>
          </Card>

          <Card as="section">
            <CardHeader title="Activity" />
            {history.loading && !history.data ? (
              <div className="p-5"><Spinner /></div>
            ) : history.error ? (
              <div className="p-5"><ErrorState error={history.error} onRetry={history.reload} /></div>
            ) : (
              <ol className="relative space-y-4 p-5">
                {(history.data ?? []).map((e, i) => (
                  <li key={`${e.created_at}-${i}`} className="relative pl-5">
                    <span className="absolute left-0 top-1.5 h-2 w-2 rounded-full bg-forest-600" aria-hidden />
                    <p className="text-sm font-semibold">{STATUS_META[e.to_status].label}</p>
                    {e.note && <p className="text-xs text-warm-800">{e.note}</p>}
                    <p className="text-xs text-warm-600"><time dateTime={e.created_at}>{formatDateTime(e.created_at)}</time></p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>

      {scheduling && (
        <SchedulePickupModal
          donation={d}
          busy={actions.isPending('schedule', d.id)}
          onClose={() => setScheduling(false)}
          onSubmit={async (iso, fleet) => {
            if (await actions.schedule(d, iso, fleet)) setScheduling(false);
          }}
        />
      )}
      <DonationFormModal
        open={editing}
        donation={d}
        onClose={() => setEditing(false)}
        onSaved={(saved: Donation) => {
          setEditing(false);
          donation.setData(() => saved);
          analysis.reload();
        }}
      />
      <Modal
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title="Cancel this donation?"
        description={d.food_name}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmCancel(false)}>Keep it</Button>
            <Button variant="danger" loading={actions.isPending('cancel', d.id)} onClick={async () => { await actions.cancel(d); setConfirmCancel(false); }}>Cancel donation</Button>
          </>
        }
      >
        <p className="text-sm text-warm-800">{d.claimed_by_ngo ? `${d.claimed_by_ngo.name} has claimed this donation. Please call them before cancelling.` : 'It will be removed from the NGO queue. The record and its history are kept.'}</p>
      </Modal>
    </>
  );
}
