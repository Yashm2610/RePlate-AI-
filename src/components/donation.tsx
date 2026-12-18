import React from 'react';
import { motion } from 'motion/react';
import { Clock, MapPin, Package, Thermometer, Users } from 'lucide-react';
import type { Donation, RescueStatus, UrgencyLevel } from '../types';
import { Badge } from './ui';
import { Link } from '../router';
import { ACTIVE_STATUSES, cn, formatNumber, formatTimeLeft, STATUS_META, TEMPERATURE_LABEL, URGENCY_META, WORKFLOW } from '../utils';

export function StatusBadge({ status }: { status: RescueStatus }) {
  const meta = STATUS_META[status];
  return <Badge tone={meta.tone} dot>{meta.label}</Badge>;
}

export function UrgencyBadge({ urgency }: { urgency: UrgencyLevel }) {
  const meta = URGENCY_META[urgency];
  return <Badge tone={meta.tone}>{meta.label} urgency</Badge>;
}

export function DeadlineText({ donation, className }: { donation: Donation; className?: string }) {
  const active = ACTIVE_STATUSES.includes(donation.status);
  const t = formatTimeLeft(donation.pickup_deadline);
  return (
    <span className={cn('inline-flex items-center gap-1.5', active && (t.isPast || t.minutes < 120) && 'font-semibold text-red-700', className)}>
      <Clock className="h-3.5 w-3.5 flex-none" aria-hidden />
      {active ? t.text : `Deadline ${new Date(donation.pickup_deadline).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`}
    </span>
  );
}

/** Compact, keyboard-accessible donation summary. Actions are passed in by each role's page. */
export function DonationCard({ donation, actions, showDonor = true }: { donation: Donation; actions?: React.ReactNode; showDonor?: boolean }) {
  const isActive = donation.status === 'available' || donation.status === 'matched';
  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="card group flex flex-col p-4 transition-shadow hover:shadow-raised"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/app/donations/${donation.id}`} className="block rounded font-display text-base font-semibold leading-snug text-forest-950 hover:text-forest-700">
            {donation.food_name}
          </Link>
          <p className="mt-0.5 truncate text-sm text-warm-700">
            {formatNumber(donation.quantity, 1)} {donation.unit} · {donation.category}
            {showDonor && <> · {donation.donor_name}</>}
          </p>
        </div>
        <div className="flex flex-none flex-col items-end gap-1.5">
          <StatusBadge status={donation.status} />
          {isActive && <UrgencyBadge urgency={donation.urgency} />}
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1.5 text-sm text-warm-800 sm:grid-cols-2">
        <div className="flex items-center gap-1.5">
          <dt className="sr-only">Pickup deadline</dt>
          <dd><DeadlineText donation={donation} /></dd>
        </div>
        <div className="flex min-w-0 items-center gap-1.5">
          <dt className="sr-only">Pickup location</dt>
          <MapPin className="h-3.5 w-3.5 flex-none" aria-hidden />
          <dd className="truncate">{donation.pickup_area || donation.pickup_location}</dd>
        </div>
        <div className="flex items-center gap-1.5">
          <dt className="sr-only">Storage temperature</dt>
          <Thermometer className="h-3.5 w-3.5 flex-none" aria-hidden />
          <dd>{TEMPERATURE_LABEL[donation.temperature_requirement]}</dd>
        </div>
        <div className="flex items-center gap-1.5">
          <dt className="sr-only">Estimated meals</dt>
          <Users className="h-3.5 w-3.5 flex-none" aria-hidden />
          <dd title="Rule-of-thumb estimate from quantity and category">≈ {formatNumber(donation.estimated_meals)} meals (est.)</dd>
        </div>
        {donation.claimed_by_ngo && (
          <div className="flex min-w-0 items-center gap-1.5 sm:col-span-2">
            <dt className="sr-only">Claimed by</dt>
            <Package className="h-3.5 w-3.5 flex-none" aria-hidden />
            <dd className="truncate">Claimed by {donation.claimed_by_ngo.name}</dd>
          </div>
        )}
      </dl>

      {actions && <div className="mt-4 flex flex-wrap gap-2 border-t border-warm-100 pt-3">{actions}</div>}
    </motion.article>
  );
}

/** Horizontal progress through the rescue workflow; terminal states are shown explicitly. */
export function WorkflowProgress({ status }: { status: RescueStatus }) {
  if (status === 'cancelled' || status === 'expired' || status === 'rejected') {
    return (
      <div className={cn('rounded-lg px-4 py-3 text-sm font-medium', status !== 'cancelled' ? 'bg-red-50 text-red-800' : 'bg-warm-100 text-warm-800')}>
        {STATUS_META[status].label}: {STATUS_META[status].description}.
      </div>
    );
  }
  const current = WORKFLOW.indexOf(status === 'matched' ? 'available' : status);
  return (
    <ol className="grid grid-cols-5 gap-1.5" aria-label="Rescue progress">
      {WORKFLOW.map((step, i) => {
        const done = i <= current;
        return (
          <li key={step} className="min-w-0" aria-current={i === current ? 'step' : undefined}>
            <div className="h-1.5 overflow-hidden rounded-full bg-warm-200">
              <motion.div
                className="h-full rounded-full bg-forest-600"
                initial={false}
                animate={{ width: done ? '100%' : '0%' }}
                transition={{ duration: 0.4, delay: i * 0.05 }}
              />
            </div>
            <p className={cn('mt-1.5 truncate text-xs', done ? 'font-semibold text-forest-900' : 'text-warm-600')}>{STATUS_META[step].label}</p>
          </li>
        );
      })}
    </ol>
  );
}
