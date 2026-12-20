import { Lightbulb } from 'lucide-react';
import type { Donation, UserRole } from '../types';

type Guide = { title: string; body: string };

/** Plain-language guidance: what this user should do now for this donation. */
export function nextStep(d: Donation, role: UserRole, isOwner: boolean, isClaimer: boolean, myNgoId?: string | null): Guide | null {
  const ngo = d.claimed_by_ngo?.name ?? 'The NGO';
  switch (d.status) {
    case 'available':
      if (role === 'ngo') return { title: 'Can you collect this in time?', body: 'Press Accept donation to claim it. Only one NGO can claim a donation, and the donor sees it straight away.' };
      if (isOwner) return { title: 'Waiting for an NGO', body: 'Nearby verified NGOs can see this now. To ask one NGO first, press Offer next to it in the matches list.' };
      return { title: 'Waiting for an NGO', body: 'No NGO has claimed this donation yet.' };
    case 'matched': {
      const offered = d.matched_ngo?.name ?? 'one NGO';
      if (role === 'ngo' && d.matched_ngo?.id === myNgoId) return { title: 'This donation was offered to you', body: 'Accept it if you can collect before the deadline, or decline so other NGOs can take it.' };
      if (isOwner) return { title: `Waiting for ${offered} to answer`, body: 'Only they can accept for now. Withdraw the offer to open it to every NGO again.' };
      return { title: `Offered to ${offered}`, body: 'Other NGOs can accept it only if this offer is declined or withdrawn.' };
    }
    case 'accepted':
      if (isClaimer) return { title: 'Next: schedule the pickup', body: 'Choose a pickup time before the deadline and the vehicle you will send, so the donor knows when to expect you.' };
      if (isOwner) return { title: `${ngo} will collect this`, body: 'They will schedule a pickup time next. Use the phone number below if you need to coordinate.' };
      return { title: 'Claimed', body: `${ngo} has claimed this donation and will schedule a pickup.` };
    case 'pickup_scheduled':
      if (isClaimer) return { title: 'Next: check the food and pick it up', body: 'At pickup, press Record pickup and answer the quick checklist. If something is wrong, refuse the food there.' };
      if (isOwner) return { title: 'Pickup is booked', body: 'Have the food packed and ready at the pickup time shown below.' };
      return { title: 'Pickup is booked', body: `${ngo} is on the way at the scheduled time.` };
    case 'picked_up':
      if (isClaimer) return { title: 'Next: confirm delivery', body: 'Once the food has reached the people you serve, press Confirm delivery to close the rescue.' };
      return { title: 'Food is on its way', body: `${ngo} checked and picked up the food and is taking it to people in need.` };
    case 'delivered':
      return { title: 'Rescue complete', body: 'The food was delivered. It now counts towards the impact figures.' };
    case 'rejected':
      return { title: 'Refused at pickup', body: 'The collecting NGO found a problem during its check, so the food was not taken. The reason is in the inspection record.' };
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
