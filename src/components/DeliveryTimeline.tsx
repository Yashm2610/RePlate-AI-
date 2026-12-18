import { CheckCircle2, Circle, Clock, PackageCheck, Truck, XCircle } from 'lucide-react';
import type { Donation, RescueStatus, StatusEvent } from '../types';
import { cn, formatDateTime, formatRelative, STATUS_META, WORKFLOW } from '../utils';

const STEP_ICON: Partial<Record<RescueStatus, typeof Circle>> = {
  pickup_scheduled: Clock,
  collected: Truck,
  completed: PackageCheck,
};

function duration(fromIso: string, toIso: string): string {
  const mins = Math.max(0, Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 60000));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h < 24 ? `${h} h${m ? ` ${m} min` : ''}` : `${Math.floor(h / 24)} d ${h % 24} h`;
}

/**
 * Step-by-step delivery timeline built only from recorded status events.
 * Upcoming steps show the scheduled pickup time or deadline when known; nothing is estimated.
 */
export function DeliveryTimeline({ donation, events }: { donation: Donation; events: StatusEvent[] }) {
  // Latest event per status (a status can only be reached once in the forward flow).
  const reached = new Map<RescueStatus, StatusEvent>();
  for (const e of events) reached.set(e.to_status, e);
  const createdAt = reached.get('available')?.created_at ?? donation.created_at;

  const terminal = donation.status === 'cancelled' || donation.status === 'expired' ? reached.get(donation.status) : undefined;
  const currentIdx = WORKFLOW.indexOf(donation.status);
  const lastReachedIdx = Math.max(0, ...WORKFLOW.map((s, i) => (reached.has(s) || i <= currentIdx ? i : 0)));
  const delivered = reached.get('completed');

  const plannedFor = (step: RescueStatus): string | null => {
    if (step === 'collected') return donation.claimed_by_ngo?.pickupTime ?? null;
    return null;
  };

  let prevAt = createdAt;
  return (
    <div className="p-5">
      {delivered && (
        <p className="mb-4 rounded-lg bg-forest-50 px-3 py-2 text-sm text-forest-900">
          Delivered {formatRelative(delivered.created_at)} · total rescue time {duration(createdAt, delivered.created_at)}
        </p>
      )}
      <ol className="relative" aria-label="Delivery timeline">
        {WORKFLOW.map((step, i) => {
          const ev = step === 'available' ? reached.get('available') ?? ({ created_at: createdAt, note: '' } as StatusEvent) : reached.get(step);
          const done = !!ev || i <= currentIdx;
          const stopped = !!terminal && i > lastReachedIdx;
          const isCurrent = i === currentIdx && !delivered;
          const Icon = done ? STEP_ICON[step] ?? CheckCircle2 : Circle;
          const at = ev?.created_at;
          const sincePrev = at ? duration(prevAt, at) : null;
          if (at) prevAt = at;
          const planned = !done ? plannedFor(step) : null;
          const isLast = i === WORKFLOW.length - 1 && !terminal;
          return (
            <li key={step} className="relative flex gap-3 pb-5 last:pb-0" aria-current={isCurrent ? 'step' : undefined}>
              {!isLast && (
                <span className={cn('absolute left-[11px] top-6 h-[calc(100%-1.25rem)] w-0.5', done && i < lastReachedIdx ? 'bg-forest-500' : 'bg-warm-200')} aria-hidden />
              )}
              <Icon
                className={cn('relative z-10 h-6 w-6 flex-none rounded-full bg-white', done ? 'text-forest-600' : stopped ? 'text-warm-300' : 'text-warm-400', isCurrent && 'ring-4 ring-forest-100')}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <p className={cn('text-sm', done ? 'font-semibold text-warm-900' : 'text-warm-600', stopped && 'line-through')}>
                  {STATUS_META[step].label}
                  {isCurrent && <span className="ml-2 text-xs font-medium text-forest-700">Current</span>}
                </p>
                {at ? (
                  <p className="text-xs text-warm-600">
                    <time dateTime={at}>{formatDateTime(at)}</time>
                    {i > 0 && sincePrev && <span> · {sincePrev} after previous step</span>}
                  </p>
                ) : done ? (
                  <p className="text-xs text-warm-500">Time not recorded</p>
                ) : planned ? (
                  <p className="text-xs text-warm-700">Planned for <time dateTime={planned}>{formatDateTime(planned)}</time></p>
                ) : step === 'collected' && !stopped ? (
                  <p className="text-xs text-warm-600">Must be collected before <time dateTime={donation.pickup_deadline}>{formatDateTime(donation.pickup_deadline)}</time></p>
                ) : (
                  <p className="text-xs text-warm-500">{stopped ? 'Not reached' : 'Pending'}</p>
                )}
                {ev?.note && <p className="mt-0.5 text-xs text-warm-800">{ev.note}</p>}
                {step === 'pickup_scheduled' && done && donation.claimed_by_ngo?.fleetAssigned && (
                  <p className="mt-0.5 text-xs text-warm-700">Vehicle: {donation.claimed_by_ngo.fleetAssigned}</p>
                )}
              </div>
            </li>
          );
        })}
        {terminal && (
          <li className="relative flex gap-3">
            <XCircle className="relative z-10 h-6 w-6 flex-none rounded-full bg-white text-red-600" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-red-800">{STATUS_META[terminal.to_status].label}</p>
              <p className="text-xs text-warm-600"><time dateTime={terminal.created_at}>{formatDateTime(terminal.created_at)}</time></p>
              {terminal.note && <p className="mt-0.5 text-xs text-warm-800">{terminal.note}</p>}
            </div>
          </li>
        )}
      </ol>
    </div>
  );
}
