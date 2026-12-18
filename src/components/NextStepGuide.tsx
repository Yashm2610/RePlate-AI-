import { Lightbulb } from 'lucide-react';
import type { Donation, UserRole } from '../types';

type Guide = { title: string; body: string };

/** Plain-language guidance: what this user should do now for this donation. */
export function nextStep(d: Donation, role: UserRole, isOwner: boolean, isClaimer: boolean): Guide | null {
  const ngo = d.claimed_by_ngo?.name ?? 'The NGO';
  switch (d.status) {
    case 'available':
      if (role === 'ngo') return { title: 'Can you collect this in time?', body: 'Press Accept donation to claim it. Only one NGO can claim a donation, and the donor is told straight away.' };
      if (isOwner) return { title: 'Waiting for an NGO', body: 'Nearby verified NGOs can see this now. You will see who claims it here. You can still edit or cancel it.' };
      return { title: 'Waiting for an NGO', body: 'No NGO has claimed this donation yet.' };
    case 'accepted':
      if (isClaimer) return { title: 'Next: schedule the pickup', body: 'Choose a pickup time before the deadline and the vehicle you will send, so the donor knows when to expect you.' };
      if (isOwner) return { title: `${ngo} will collect this`, body: 'They will schedule a pickup time next. Use the phone number below if you need to coordinate.' };
      return { title: 'Claimed', body: `${ngo} has claimed this donation and will schedule a pickup.` };
    case 'pickup_scheduled':
      if (isClaimer) return { title: 'Next: collect the food', body: 'At pickup, check temperature, packaging and smell. Refuse anything that fails. Then press Mark collected.' };
      if (isOwner) return { title: 'Pickup is booked', body: 'Have the food packed and ready at the pickup time shown below.' };
      return { title: 'Pickup is booked', body: `${ngo} is on the way at the scheduled time.` };
    case 'collected':
      if (isClaimer) return { title: 'Next: confirm delivery', body: 'Once the food has reached the people you serve, press Confirm delivered to close the rescue.' };
      return { title: 'Food is on its way', body: `${ngo} has collected the food and is delivering it.` };
    case 'completed':
      return { title: 'Rescue complete', body: 'The food was delivered. It now counts towards the impact figures.' };
    case 'cancelled':
      return { title: 'Cancelled', body: 'This donation was withdrawn. Its record and timeline are kept below.' };
    case 'expired':
      return { title: 'Expired', body: 'The pickup deadline passed before collection, so this food should not be distributed.' };
  }
}

export function NextStepGuide({ guide }: { guide: Guide | null }) {
  if (!guide) return null;
  return (
    <div className="mt-4 flex gap-3 rounded-lg border border-forest-100 bg-forest-50/60 px-4 py-3" role="status">
      <Lightbulb className="mt-0.5 h-4 w-4 flex-none text-forest-700" aria-hidden />
      <div>
        <p className="text-sm font-semibold text-forest-900">{guide.title}</p>
        <p className="text-sm text-warm-800">{guide.body}</p>
      </div>
    </div>
  );
}
