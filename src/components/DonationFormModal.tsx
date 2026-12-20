import React, { useMemo, useState } from 'react';
import { PhotoPicker } from './PhotoPicker';
import { QuickFill } from './QuickFill';
import type { ParsedDonation } from '../services/api';
import { ShieldAlert } from 'lucide-react';
import type { Donation, DonationInput, FoodCategory, TemperatureRequirement } from '../types';
import { FOOD_CATEGORIES } from '../types';
import { api } from '../services/api';
import { checkFoodSafety } from '../engine/foodSafety';
import { Alert, Button, Field, Modal } from './ui';
import { localInputToIso, TEMPERATURE_LABEL, toLocalInputValue } from '../utils';

// Mirrors backend/app/policy.py MAX_PICKUP_WINDOW_HOURS (the server enforces it).
const MAX_WINDOW_HOURS: Record<FoodCategory, number> = {
  'Cooked Meals': 24,
  'Dairy & Refrigerated': 48,
  'Bakery & Pastry': 72,
  'Fresh Produce': 120,
  Beverages: 720,
  'Packaged & Canned': 720
};

const DEFAULT_TEMPERATURE: Record<FoodCategory, TemperatureRequirement> = {
  'Cooked Meals': 'hot-holding',
  'Dairy & Refrigerated': 'chilled',
  'Bakery & Pastry': 'ambient',
  'Fresh Produce': 'chilled',
  Beverages: 'ambient',
  'Packaged & Canned': 'ambient'
};

const DONOR_TYPES = ['Restaurant', 'Hotel & Banquet', 'Supermarket', 'Corporate Cafeteria', 'Bakery', 'Event Catering', 'Commercial Kitchen'];

interface FormState {
  food_name: string;
  category: FoodCategory;
  quantity: string;
  unit: string;
  description: string;
  storage_information: string;
  temperature_requirement: TemperatureRequirement;
  pickup_location: string;
  pickup_area: string;
  pickup_deadline: string;
  donor_type: string;
  image_url: string | null;
}

function initialState(donation?: Donation): FormState {
  if (donation) {
    return {
      food_name: donation.food_name,
      category: donation.category,
      quantity: String(donation.quantity),
      unit: donation.unit,
      description: donation.description,
      storage_information: donation.storage_information,
      temperature_requirement: donation.temperature_requirement,
      pickup_location: donation.pickup_location,
      pickup_area: donation.pickup_area,
      pickup_deadline: toLocalInputValue(new Date(donation.pickup_deadline)),
      donor_type: donation.donor_type,
      image_url: donation.image_url
    };
  }
  return {
    food_name: '',
    category: 'Cooked Meals',
    quantity: '',
    unit: 'portions',
    description: '',
    storage_information: '',
    temperature_requirement: 'hot-holding',
    pickup_location: '',
    pickup_area: '',
    pickup_deadline: toLocalInputValue(new Date(Date.now() + 3 * 3600_000)),
    donor_type: 'Restaurant',
    image_url: null
  };
}

type Errors = Partial<Record<keyof FormState, string>>;

function validate(s: FormState): Errors {
  const e: Errors = {};
  if (s.food_name.trim().length < 2) e.food_name = 'Describe the food (at least 2 characters).';
  const qty = Number(s.quantity);
  if (!s.quantity || !Number.isFinite(qty) || qty <= 0) e.quantity = 'Enter a quantity greater than 0.';
  else if (qty > 100_000) e.quantity = 'Quantity looks too large; split very large donations.';
  if (!s.unit.trim()) e.unit = 'Enter a unit, e.g. portions, kg, trays.';
  if (s.pickup_location.trim().length < 2) e.pickup_location = 'Enter the pickup address.';
  if (!s.pickup_deadline) e.pickup_deadline = 'Choose a pickup deadline.';
  else {
    const deadline = new Date(s.pickup_deadline).getTime();
    const hours = (deadline - Date.now()) / 3600_000;
    if (hours <= 0) e.pickup_deadline = 'The deadline must be in the future.';
    else if (hours > MAX_WINDOW_HOURS[s.category])
      e.pickup_deadline = `${s.category} must be collected within ${MAX_WINDOW_HOURS[s.category]} hours.`;
  }
  return e;
}

export function DonationFormModal({ open, onClose, onSaved, donation }: {
  open: boolean;
  onClose: () => void;
  onSaved: (donation: Donation) => void;
  donation?: Donation;
}) {
  const editing = Boolean(donation);
  const [state, setState] = useState<FormState>(() => initialState(donation));
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Reset whenever the dialog is (re)opened.
  React.useEffect(() => {
    if (open) {
      setState(initialState(donation));
      setErrors({});
      setSubmitError(null);
    }
  }, [open, donation]);

  const safety = useMemo(
    () => checkFoodSafety(state.category, state.storage_information, state.temperature_requirement),
    [state.category, state.storage_information, state.temperature_requirement]
  );

  const applyParsed = (parsed: ParsedDonation) => {
    const f = parsed.fields;
    setState((prev) => {
      const next = { ...prev };
      if (f.food_name) next.food_name = String(f.food_name.value);
      if (f.category && FOOD_CATEGORIES.includes(f.category.value as FoodCategory)) {
        next.category = f.category.value as FoodCategory;
        next.temperature_requirement = DEFAULT_TEMPERATURE[next.category];
      }
      if (f.temperature_requirement) next.temperature_requirement = f.temperature_requirement.value as FormState['temperature_requirement'];
      if (f.quantity) next.quantity = String(f.quantity.value);
      if (f.unit) next.unit = String(f.unit.value);
      if (f.pickup_location) next.pickup_location = String(f.pickup_location.value);
      if (f.pickup_deadline) next.pickup_deadline = toLocalInputValue(new Date(String(f.pickup_deadline.value)));
      return next;
    });
    setErrors({});
  };

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setState((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'category' && !editing) next.temperature_requirement = DEFAULT_TEMPERATURE[value as FoodCategory];
      return next;
    });
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate(state);
    setErrors(found);
    if (Object.keys(found).length) return;
    const payload: DonationInput = {
      food_name: state.food_name.trim(),
      category: state.category,
      quantity: Number(state.quantity),
      unit: state.unit.trim(),
      description: state.description.trim(),
      storage_information: state.storage_information.trim(),
      temperature_requirement: state.temperature_requirement,
      pickup_location: state.pickup_location.trim(),
      pickup_area: state.pickup_area.trim(),
      pickup_deadline: localInputToIso(state.pickup_deadline),
      donor_type: state.donor_type,
      image_url: state.image_url
    };
    setSaving(true);
    setSubmitError(null);
    try {
      let saved: Donation;
      if (editing) {
        const { donor_type: _ignored, ...changes } = payload; // not editable after posting
        saved = await api.updateDonation(donation!.id, changes);
      } else {
        saved = await api.createDonation(payload);
      }
      onSaved(saved);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not save the donation.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editing ? 'Edit donation' : 'Post surplus food'}
      description={editing ? 'Only available donations can be edited.' : 'Nearby verified NGOs see it as soon as it is published.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="donation-form" loading={saving}>{editing ? 'Save changes' : 'Publish donation'}</Button>
        </>
      }
    >
      <form id="donation-form" onSubmit={submit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {submitError && <Alert tone="danger" className="sm:col-span-2">{submitError}</Alert>}

        {!editing && <QuickFill onApply={applyParsed} />}

        <Field label="What food is it?" required error={errors.food_name} className="sm:col-span-2">
          {(p) => <input {...p} className="field-input" value={state.food_name} maxLength={160} placeholder="e.g. Vegetable biryani trays" onChange={(e) => set('food_name', e.target.value)} />}
        </Field>

        <Field label="Category" required>
          {(p) => (
            <select {...p} className="field-input" value={state.category} onChange={(e) => set('category', e.target.value as FoodCategory)}>
              {FOOD_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          )}
        </Field>

        <Field label="Storage temperature" required>
          {(p) => (
            <select {...p} className="field-input" value={state.temperature_requirement} onChange={(e) => set('temperature_requirement', e.target.value as TemperatureRequirement)}>
              {(Object.keys(TEMPERATURE_LABEL) as TemperatureRequirement[]).map((t) => <option key={t} value={t}>{TEMPERATURE_LABEL[t]}</option>)}
            </select>
          )}
        </Field>

        <Field label="Quantity" required error={errors.quantity}>
          {(p) => <input {...p} className="field-input" type="number" inputMode="decimal" min="0" step="any" value={state.quantity} onChange={(e) => set('quantity', e.target.value)} />}
        </Field>

        <Field label="Unit" required error={errors.unit} hint="Use kg for the most accurate impact figures.">
          {(p) => <input {...p} className="field-input" value={state.unit} maxLength={60} onChange={(e) => set('unit', e.target.value)} />}
        </Field>

        <Field label="Pickup address" required error={errors.pickup_location} className="sm:col-span-2">
          {(p) => <input {...p} className="field-input" value={state.pickup_location} maxLength={255} autoComplete="street-address" onChange={(e) => set('pickup_location', e.target.value)} />}
        </Field>

        <Field label="Area / neighbourhood">
          {(p) => <input {...p} className="field-input" value={state.pickup_area} maxLength={120} onChange={(e) => set('pickup_area', e.target.value)} />}
        </Field>

        <Field label="Pickup deadline" required error={errors.pickup_deadline} hint={`Up to ${MAX_WINDOW_HOURS[state.category]} h for ${state.category.toLowerCase()}.`}>
          {(p) => <input {...p} className="field-input" type="datetime-local" value={state.pickup_deadline} onChange={(e) => set('pickup_deadline', e.target.value)} />}
        </Field>

        <Field label="Storage & handling details" className="sm:col-span-2" hint="Holding temperature, packaging, when it was prepared. NGOs rely on this.">
          {(p) => <textarea {...p} rows={3} className="field-input" value={state.storage_information} maxLength={2000} onChange={(e) => set('storage_information', e.target.value)} />}
        </Field>

        <Field label="Photo (optional)" className="sm:col-span-2" hint="A photo helps NGOs judge volume and packaging. It does not replace the storage details above.">
          {(p) => <PhotoPicker id={p.id} value={state.image_url} onChange={(url) => setState((prev) => ({ ...prev, image_url: url }))} />}
        </Field>

        <Field label="Notes for the NGO" className="sm:col-span-2">
          {(p) => <textarea {...p} rows={2} className="field-input" value={state.description} maxLength={2000} placeholder="Allergens, access instructions, contact on site…" onChange={(e) => set('description', e.target.value)} />}
        </Field>

        {!editing && <Field label="Business type">
          {(p) => (
            <select {...p} className="field-input" value={state.donor_type} onChange={(e) => set('donor_type', e.target.value)}>
              {DONOR_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          )}
        </Field>}

        {(safety.warnings.length > 0 || safety.handlingConsiderations.length > 0) && (
          <div className="sm:col-span-2">
            <Alert tone={safety.warnings.length ? 'warning' : 'info'} title="Food-safety guidance (rule-based checklist, not a safety verification)">
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {safety.warnings.map((w) => <li key={w}>{w}</li>)}
                {safety.handlingConsiderations.slice(0, 2).map((h) => <li key={h}>{h}</li>)}
              </ul>
            </Alert>
          </div>
        )}
        <p className="flex items-start gap-2 text-xs text-warm-700 sm:col-span-2">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 flex-none" aria-hidden />
          You remain responsible for food safety. The receiving NGO inspects food at pickup.
        </p>
      </form>
    </Modal>
  );
}
