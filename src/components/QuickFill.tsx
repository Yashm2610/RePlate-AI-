import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Sparkles, Wand2 } from 'lucide-react';
import { api, type ParsedDonation } from '../services/api';
import { Button } from './ui';

const LABELS: Record<string, string> = {
  food_name: 'Food', category: 'Category', quantity: 'Quantity', unit: 'Unit',
  temperature_requirement: 'Temperature', pickup_location: 'Pickup address',
  pickup_deadline: 'Deadline', pickup_deadline_local_time: 'Deadline (time)', storage_information: 'Storage details'
};

/**
 * "Describe it in one sentence": rule-based field suggestions. The donor still
 * reviews every field; storage details are never filled in for them.
 */
export function QuickFill({ onApply }: { onApply: (parsed: ParsedDonation) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ParsedDonation | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (text.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const parsed = await api.parseDonation(text);
      setResult(parsed);
      onApply(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-forest-200 bg-gradient-to-br from-forest-50 to-paper p-4 sm:col-span-2">
      <label htmlFor="quickfill" className="flex items-center gap-2 text-sm font-semibold text-forest-950">
        <Wand2 className="h-4 w-4 text-forest-700" aria-hidden /> Describe it in one sentence
      </label>
      <p className="mt-0.5 text-xs text-warm-700">We fill in what we can recognise. Pattern matching, not AI. Check every field below.</p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          id="quickfill"
          className="field-input flex-1"
          value={text}
          maxLength={500}
          placeholder="e.g. 40 trays of veg biryani at Grand Hall, kept hot, pickup within 3 hours"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } }}
        />
        <Button type="button" variant="secondary" loading={busy} disabled={text.trim().length < 3} icon={<Sparkles className="h-4 w-4" />} onClick={run}>
          Fill the form
        </Button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      <AnimatePresence>
        {result && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Fields filled">
              {Object.entries(result.fields).map(([k, f], i) => (
                <motion.li key={k} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                  className="rounded-full bg-white px-2.5 py-1 text-xs text-forest-900 ring-1 ring-forest-200" title={f.note ?? undefined}>
                  <span className="font-semibold">{LABELS[k] ?? k}</span> from “{f.evidence}”{f.note ? ' *' : ''}
                </motion.li>
              ))}
            </ul>
            {result.missing.length > 0 && (
              <p className="mt-2 text-xs text-warm-700">Still needed: {result.missing.map((m) => LABELS[m] ?? m).join(', ')}.</p>
            )}
            {result.warnings.map((w) => <p key={w} className="mt-1 text-xs font-medium text-amber-800">⚠ {w}</p>)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
