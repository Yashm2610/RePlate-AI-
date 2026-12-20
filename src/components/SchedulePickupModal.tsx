import { useEffect, useState } from 'react';
import type { Donation } from '../types';
import { Alert, Button, Field, Modal } from './ui';
import { formatDateTime, localInputToIso, toLocalInputValue } from '../utils';

export function SchedulePickupModal({ donation, onClose, onSubmit, busy }: {
  donation: Donation | null;
  onClose: () => void;
  onSubmit: (pickupIso: string, fleet?: string) => void;
  busy: boolean;
}) {
  const [time, setTime] = useState('');
  const [fleet, setFleet] = useState('');

  useEffect(() => {
    if (!donation) return;
    const deadline = new Date(donation.pickup_deadline).getTime();
    const suggested = new Date(Math.min(Date.now() + 45 * 60_000, deadline - 5 * 60_000));
    setTime(toLocalInputValue(suggested));
    setFleet(donation.claimed_by_ngo?.fleetAssigned ?? '');
  }, [donation]);

  if (!donation) return <Modal open={false} onClose={onClose} title="">{null}</Modal>;
  const deadline = new Date(donation.pickup_deadline);
  const chosen = time ? new Date(time) : null;
  const error = !chosen ? 'Choose a pickup time.' : chosen > deadline ? 'Pickup must be before the donor’s deadline.' : null;

  return (
    <Modal
      open
      onClose={onClose}
      title="Schedule pickup"
      description={donation.food_name}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button loading={busy} disabled={Boolean(error)} onClick={() => onSubmit(localInputToIso(time), fleet.trim() || undefined)}>
            Confirm pickup
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Alert tone="info">Donor deadline: <strong>{formatDateTime(donation.pickup_deadline)}</strong> at {donation.pickup_location}.</Alert>
        <Field label="Pickup time" required error={time ? error : null}>
          {(p) => <input {...p} type="datetime-local" className="field-input" value={time} onChange={(e) => setTime(e.target.value)} />}
        </Field>
        <Field label="Vehicle / driver" hint="Optional, shown to the donor.">
          {(p) => <input {...p} className="field-input" maxLength={120} value={fleet} onChange={(e) => setFleet(e.target.value)} placeholder="e.g. Van 2 (refrigerated), driver Sam" />}
        </Field>
      </div>
    </Modal>
  );
}
