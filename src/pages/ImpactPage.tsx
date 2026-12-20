import { Building2, Leaf, Percent, Scale, Store, Utensils } from 'lucide-react';
import { api } from '../services/api';
import { useResource } from '../hooks/useResource';
import { Card, CardHeader, ErrorState, PageHeader, Stat } from '../components/ui';
import { NumberTicker } from '../components/NumberTicker';

/** Impact counts only completed rescues (RescueRecord rows); nothing here is projected. */
export function ImpactPage() {
  const impact = useResource(() => api.impactStats(), [], { pollMs: 120_000, live: (e) => e.type === 'donation.changed' && ['delivered', 'expired', 'rejected'].includes(e.status) });
  const s = impact.data;

  return (
    <>
      <PageHeader
        title="Platform impact"
        description="Totals across all delivered rescues on this RePlate deployment. Open, cancelled, expired and refused donations are not counted."
      />
      {impact.error && !s ? (
        <ErrorState error={impact.error} onRetry={impact.reload} title="Could not load impact figures" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Stat label="Meals rescued" value={s ? <NumberTicker value={s.meals_rescued} /> : '–'} hint="Estimated from donated quantity" icon={<Utensils className="h-4 w-4" />} loading={!s} />
            <Stat label="Food rescued" value={s ? <NumberTicker value={s.food_rescued_kg} decimals={1} suffix=" kg" /> : '–'} hint="Converted from donation units" icon={<Scale className="h-4 w-4" />} loading={!s} />
            <Stat label="Emissions avoided" value={s ? <NumberTicker value={s.carbon_offset_kg} decimals={1} suffix=" kg CO₂e" /> : '–'} hint="Estimate: 1.8 kg CO₂e per kg of food" icon={<Leaf className="h-4 w-4" />} loading={!s} />
            <Stat label="Rescue success rate" value={s ? <NumberTicker value={s.rescue_success_rate} decimals={1} suffix="%" /> : '–'} hint="Delivered ÷ (delivered + expired + refused at pickup)" icon={<Percent className="h-4 w-4" />} loading={!s} />
            <Stat label="Donors with rescues" value={s ? <NumberTicker value={s.active_donors} /> : '–'} icon={<Store className="h-4 w-4" />} loading={!s} />
            <Stat label="NGOs with rescues" value={s ? <NumberTicker value={s.active_ngos} /> : '–'} icon={<Building2 className="h-4 w-4" />} loading={!s} />
          </div>

          <Card as="section" className="mt-8">
            <CardHeader title="How these numbers are calculated" />
            <ul className="list-disc space-y-2 py-5 pl-10 pr-5 text-sm text-warm-800">
              <li>A rescue counts only after the NGO confirms delivery. Each completion writes one permanent impact record.</li>
              <li><strong>Meals</strong>: 1.5 meals per unit donated, or 3 per unit for fresh produce. This is a rule-of-thumb estimate, not a count of plates served.</li>
              <li><strong>Weight</strong>: quantities in kg are used as given. Other units are converted at 1.25 kg per unit, which is an approximation.</li>
              <li><strong>Emissions</strong>: a fixed factor of 1.8 kg CO₂e per kg of food diverted from waste (configured in the backend policy). Real values vary by food type, so treat it as indicative.</li>
            </ul>
          </Card>
        </>
      )}
    </>
  );
}
