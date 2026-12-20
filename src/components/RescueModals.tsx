import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import type { Donation, PickupInspection } from '../types';
import { Alert, Button, Field, Modal } from './ui';
import { cn, TEMPERATURE_LABEL } from '../utils';

function YesNo({ label, hint, value, onChange }: { label: string; hint: string; value: boolean | null; onChange: (v: boolean) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-forest-900">{label}</legend>
      <p className="mb-2 text-xs text-warm-700">{hint}</p>
      <div className="flex gap-2">
        {[true, false].map((v) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className={cn(
              'flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
              value === v
                ? v ? 'border-forest-600 bg-forest-50 text-forest-900' : 'border-red-400 bg-red-50 text-red-800'
                : 'border-warm-300 bg-white text-warm-800 hover:bg-warm-50'
            )}
          >
            {v ? 'Yes' : 'No'}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** The collecting NGO records what it checked. The person decides; the app only records it. */
export function PickupInspectionModal({ donation, busy, onClose, onSubmit }: {
  donation: Donation | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (inspection: PickupInspection) => void;
}) {
  const [packaging, setPackaging] = useState<boolean | null>(null);
  const [appearance, setAppearance] = useState<boolean | null>(null);
  const [temp, setTemp] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    setPackaging(null); setAppearance(null); setTemp(''); setNotes('');
  }, [donation?.id]);

  if (!donation) return <Modal open={false} onClose={onClose} title="">{null}</Modal>;

  const answered = packaging !== null && appearance !== null;
  const allGood = packaging === true && appearance === true;
  const tempValue = temp.trim() === '' ? null : Number(temp);
  const tempError = tempValue !== null && (Number.isNaN(tempValue) || tempValue < -40 || tempValue > 100) ? 'Enter a temperature between −40 and 100 °C.' : null;
  const submit = (passed: boolean) =>
    onSubmit({ passed, packaging_intact: !!packaging, appearance_ok: !!appearance, temperature_c: tempValue, notes: notes.trim() });

  return (
    <Modal
      open
      onClose={onClose}
      title="Record pickup"
      description={`${donation.food_name}: check the food before you take it.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="danger" icon={<XCircle className="h-4 w-4" />} loading={busy && !allGood} disabled={!answered || Boolean(tempError) || !notes.trim()} onClick={() => submit(false)}>
            Refuse food
          </Button>
          <Button icon={<CheckCircle2 className="h-4 w-4" />} loading={busy && allGood} disabled={!allGood || Boolean(tempError)} onClick={() => submit(true)}>
            Take food
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Alert tone="info">
          Expected storage: <strong>{TEMPERATURE_LABEL[donation.temperature_requirement]}</strong>. This record is your own check; RePlate does not judge whether food is safe.
        </Alert>
        <YesNo label="Is the packaging intact and clean?" hint="No leaks, tears or open containers." value={packaging} onChange={setPackaging} />
        <YesNo label="Does it look and smell as expected?" hint="No mould, discolouration or off smell." value={appearance} onChange={setAppearance} />
        <Field label="Measured temperature (°C)" hint="Optional. Use a probe thermometer if you have one." error={tempError}>
          {(p) => <input {...p} type="number" inputMode="decimal" step="0.1" className="field-input" value={temp} onChange={(e) => setTemp(e.target.value)} placeholder="e.g. 4" />}
        </Field>
        <Field label="Notes" hint={allGood ? 'Optional.' : 'Required if you refuse the food: say what was wrong.'}>
          {(p) => <textarea {...p} rows={2} maxLength={500} className="field-input" value={notes} onChange={(e) => setNotes(e.target.value)} />}
        </Field>
        {answered && !allGood && (
          <Alert tone="warning">Something failed the check, so the food can only be refused. Refusing ends this rescue and tells the donor why.</Alert>
        )}
      </div>
    </Modal>
  );
}

export function DeliveryConfirmModal({ donation, busy, onClose, onSubmit }: {
  donation: Donation | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (recipientsServed: number | null, notes: string) => void;
}) {
  const [people, setPeople] = useState('');
  const [notes, setNotes] = useState('');
  useEffect(() => { setPeople(''); setNotes(''); }, [donation?.id]);
  if (!donation) return <Modal open={false} onClose={onClose} title="">{null}</Modal>;

  const n = people.trim() === '' ? null : Number(people);
  const error = n !== null && (!Number.isInteger(n) || n < 0 || n > 100000) ? 'Enter a whole number of people.' : null;

  return (
    <Modal
      open
      onClose={onClose}
      title="Confirm delivery"
      description={`${donation.food_name} reached the people you serve.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button icon={<CheckCircle2 className="h-4 w-4" />} loading={busy} disabled={Boolean(error)} onClick={() => onSubmit(n, notes.trim())}>Confirm delivered</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="People served" hint="Optional. Only enter a number you actually counted; leave blank otherwise." error={error}>
          {(p) => <input {...p} type="number" min={0} step={1} className="field-input" value={people} onChange={(e) => setPeople(e.target.value)} />}
        </Field>
        <Field label="Where did it go?" hint="Optional, e.g. 'Evening meal at Harbour shelter'.">
          {(p) => <input {...p} maxLength={200} className="field-input" value={notes} onChange={(e) => setNotes(e.target.value)} />}
        </Field>
      </div>
    </Modal>
  );
}
