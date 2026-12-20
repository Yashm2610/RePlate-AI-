import { motion, useReducedMotion } from 'motion/react';
import { Clock, MapPin, Users } from 'lucide-react';
import { api } from '../services/api';
import { useResource } from '../hooks/useResource';
import { UrgencyBadge } from './donation';
import { cn, formatNumber, formatTimeLeft } from '../utils';

const TILT = ['-rotate-2', 'rotate-1', '-rotate-1'];

/**
 * The real pickup queue (public read endpoint): the three available donations with the
 * nearest deadlines, shown as a floating card stack. Nothing here is sample data. When
 * the queue is empty it says so, and it renders nothing if the API is unreachable.
 */
export function LiveQueuePreview({ dark = false, className }: { dark?: boolean; className?: string }) {
  const reduceMotion = useReducedMotion();
  const queue = useResource(() => api.listDonations({ status: 'available', limit: 50 }), [], { live: true, pollMs: 60_000 });
  if (queue.error) return null;
  const items = [...(queue.data ?? [])]
    .filter((d) => !d.is_expired)
    .sort((a, b) => new Date(a.pickup_deadline).getTime() - new Date(b.pickup_deadline).getTime())
    .slice(0, 3);

  return (
    <div className={cn('relative', className)}>
      <p className={cn('mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em]', dark ? 'text-forest-300' : 'text-warm-700')}>
        <span className="relative flex h-2 w-2" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime-400 opacity-70 motion-reduce:animate-none" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-lime-400" />
        </span>
        Live pickup queue · most urgent first
      </p>
      {queue.data === undefined ? (
        <div className="space-y-3" aria-hidden>
          {[0, 1, 2].map((i) => <div key={i} className={cn('h-24 rounded-2xl', dark ? 'bg-white/5' : 'skeleton')} />)}
        </div>
      ) : items.length === 0 ? (
        <p className={cn('rounded-2xl border border-dashed px-5 py-8 text-center text-sm', dark ? 'border-white/15 text-forest-200' : 'border-warm-300 text-warm-700')}>
          Nothing is waiting for pickup right now.
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((d, i) => {
            const t = formatTimeLeft(d.pickup_deadline);
            return (
              <motion.li
                key={d.id}
                initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.1 + i * 0.12, ease: 'easeOut' }}
                className={cn(
                  'rounded-2xl border bg-white p-4 shadow-raised transition-transform duration-300 hover:rotate-0 motion-reduce:rotate-0',
                  dark ? 'border-white/10' : 'border-warm-200',
                  TILT[i]
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 truncate font-display text-sm font-bold text-forest-950 sm:text-base">{d.food_name}</p>
                  <UrgencyBadge urgency={d.urgency} />
                </div>
                <p className="mt-0.5 truncate text-xs text-warm-700">{d.category}</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-forest-900">
                  <span className={cn('inline-flex items-center gap-1', t.minutes < 120 && 'text-red-700')}><Clock className="h-3.5 w-3.5" aria-hidden />{t.text}</span>
                  {d.pickup_area && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden />{d.pickup_area}</span>}
                  <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" aria-hidden />≈ {formatNumber(d.estimated_meals)} meals (est.)</span>
                </div>
              </motion.li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
