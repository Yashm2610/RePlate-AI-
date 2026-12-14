import { useCallback, useState } from 'react';
import { api } from '../services/api';
import type { Donation } from '../types';
import { useApp } from '../context/AppContext';

type Action = 'accept' | 'cancel' | 'collected' | 'completed' | 'schedule';

/**
 * Lifecycle actions with consistent feedback. `pending` holds "<action>:<id>" so
 * only the button that was pressed shows a spinner. Returns the updated donation
 * (or null on failure) so callers can update their lists in place.
 */
export function useDonationActions(onChanged?: (donation: Donation | null, id: string) => void) {
  const { addToast } = useApp();
  const [pending, setPending] = useState<string | null>(null);

  const run = useCallback(
    async (action: Action, donation: Donation, op: () => Promise<Donation | null>, success: string) => {
      setPending(`${action}:${donation.id}`);
      try {
        const updated = await op();
        addToast('success', success, donation.food_name);
        onChanged?.(updated, donation.id);
        return updated;
      } catch (err) {
        addToast('error', 'Action failed', err instanceof Error ? err.message : undefined);
        return null;
      } finally {
        setPending(null);
      }
    },
    [addToast, onChanged]
  );

  return {
    pending,
    isPending: (action: Action, id: string) => pending === `${action}:${id}`,
    accept: (d: Donation) => run('accept', d, () => api.acceptDonation(d.id), 'Donation accepted'),
    cancel: (d: Donation) =>
      run('cancel', d, async () => {
        await api.cancelDonation(d.id);
        return api.getDonation(d.id);
      }, 'Donation cancelled'),
    schedule: (d: Donation, pickupIso: string, fleet?: string) =>
      run('schedule', d, () => api.schedulePickup(d.id, pickupIso, fleet), 'Pickup scheduled'),
    markCollected: (d: Donation) => run('collected', d, () => api.updateStatus(d.id, 'collected'), 'Marked as collected'),
    markCompleted: (d: Donation) => run('completed', d, () => api.updateStatus(d.id, 'completed'), 'Rescue completed')
  };
}
