import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, PackageCheck, PackageSearch, Search, Truck } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { useResource } from '../hooks/useResource';
import { useDonationActions } from '../hooks/useDonationActions';
import { FOOD_CATEGORIES, type Donation, type NGO, type NGOAvailability, type RescueStatus, type UrgencyLevel } from '../types';
import { Alert, Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, PageHeader, SkeletonRows, Spinner, Tabs } from '../components/ui';
import { DonationCard } from '../components/donation';
import { SchedulePickupModal } from '../components/SchedulePickupModal';
import { DeliveryConfirmModal, PickupInspectionModal } from '../components/RescueModals';
import { navigate } from '../router';
import { formatNumber } from '../utils';

function useMyNgo() {
  const { user } = useApp();
  return useResource<NGO | null>(() => (user?.ngo_id ? api.getNgo(user.ngo_id) : Promise.resolve(null)), [user?.ngo_id]);
}

function NgoStatusAlert({ ngo }: { ngo: NGO | null | undefined }) {
  if (!ngo) return null;
  if (ngo.verification_status === 'pending')
    return <Alert tone="warning" className="mb-6" title="Verification pending">An administrator is reviewing {ngo.name}. You can browse donations, and you can accept them once verified.</Alert>;
  if (ngo.verification_status === 'rejected')
    return <Alert tone="danger" className="mb-6" title="Verification declined">{ngo.name} cannot accept donations. Contact the RePlate team if you think this is a mistake.</Alert>;
  if (ngo.availability === 'off-duty')
    return (
      <Alert tone="info" className="mb-6" title="You are marked off-duty" action={<Button size="sm" variant="secondary" onClick={() => navigate('/app/ngo')}>Change</Button>}>
        Switch to active in your NGO profile to accept donations.
      </Alert>
    );
  return null;
}

// ----------------------------------------------------------------------------- Available food

export function NgoQueuePage() {
  const ngo = useMyNgo();
  const { user } = useApp();
  const myNgoId = user?.ngo_id;
  // Open donations plus any offered specifically to this NGO.
  const donations = useResource(
    () =>
      Promise.all([api.listDonations({ status: 'available', limit: 500 }), api.listDonations({ status: 'matched', limit: 500 })]).then(
        ([open, matched]) => [...matched.filter((d) => d.matched_ngo?.id === myNgoId), ...open]
      ),
    [myNgoId],
    { pollMs: 20_000, live: true }
  );
  const [category, setCategory] = useState('all');
  const [urgency, setUrgency] = useState<'all' | UrgencyLevel>('all');
  const [search, setSearch] = useState('');
  const actions = useDonationActions((updated, id) => {
    // Claimed donations leave the queue; jump to the rescue to schedule pickup.
    donations.setData((list) => list?.filter((d) => d.id !== id));
    if (updated) navigate(`/app/donations/${id}`);
  });

  const canAccept = ngo.data?.verification_status === 'verified' && ngo.data.availability !== 'off-duty';
  const accepts = new Set(ngo.data?.accepted_categories ?? []);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (donations.data ?? [])
      .filter((d) => category === 'all' || d.category === category)
      .filter((d) => urgency === 'all' || d.urgency === urgency)
      .filter((d) => !q || `${d.food_name} ${d.donor_name} ${d.pickup_area} ${d.pickup_location}`.toLowerCase().includes(q))
      .sort((a, b) => Number(b.status === 'matched') - Number(a.status === 'matched') || b.priority_score - a.priority_score);
  }, [donations.data, category, urgency, search]);

  const critical = (donations.data ?? []).filter((d) => d.urgency === 'critical').length;

  return (
    <>
      <PageHeader
        eyebrow={ngo.data?.name}
        title="Available food"
        description="Food that needs collecting, most urgent first. Offers made directly to your NGO are pinned to the top. Updates every 20 seconds."
        actions={critical > 0 ? <Badge tone="danger" dot>{critical} critical</Badge> : undefined}
      />
      <NgoStatusAlert ngo={ngo.data} />

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <label className="relative">
          <span className="sr-only">Search donations</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-warm-600" aria-hidden />
          <input className="field-input pl-9" placeholder="Search food, donor or area" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label>
          <span className="sr-only">Category</span>
          <select className="field-input" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All categories</option>
            {FOOD_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>
          <span className="sr-only">Urgency</span>
          <select className="field-input" value={urgency} onChange={(e) => setUrgency(e.target.value as typeof urgency)}>
            <option value="all">Any urgency</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
      </div>

      {donations.error && !donations.data ? (
        <ErrorState error={donations.error} onRetry={donations.reload} title="Could not load available donations" />
      ) : donations.loading && !donations.data ? (
        <SkeletonRows rows={4} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<PackageSearch className="h-6 w-6" />}
          title={donations.data?.length ? 'No donations match these filters' : 'No food waiting right now'}
          description={donations.data?.length ? 'Try clearing the filters.' : 'New donations appear here automatically.'}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {visible.map((d) => {
            const outsideScope = accepts.size > 0 && !accepts.has(d.category);
            const offered = d.status === 'matched';
            return (
              <DonationCard
                key={d.id}
                donation={d}
                actions={
                  <>
                    <Button
                      size="sm"
                      icon={<PackageCheck className="h-3.5 w-3.5" />}
                      disabled={!canAccept || Boolean(actions.pending)}
                      loading={actions.isPending('accept', d.id)}
                      onClick={() => actions.accept(d)}
                      title={!canAccept ? 'Your NGO must be verified and on duty to accept' : undefined}
                    >
                      Accept
                    </Button>
                    {offered && (
                      <Button size="sm" variant="secondary" loading={actions.isPending('decline', d.id)} disabled={Boolean(actions.pending)} onClick={() => actions.decline(d)}>
                        Decline
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => navigate(`/app/donations/${d.id}`)}>Details & match</Button>
                    {offered && <Badge tone="brand">Offered to you</Badge>}
                    {outsideScope && <span className="self-center text-xs text-amber-800">Not in your accepted categories</span>}
                  </>
                }
              />
            );
          })}
        </div>
      )}
    </>
  );
}

// ----------------------------------------------------------------------------- My rescues

type RescueView = 'active' | 'done';
const RESCUE_STATUSES: Record<RescueView, RescueStatus[]> = {
  active: ['accepted', 'pickup_scheduled', 'picked_up'],
  done: ['delivered', 'rejected', 'cancelled', 'expired']
};

export function NgoRescuesPage() {
  const { user } = useApp();
  const rescues = useResource(() => api.listDonations({ ngo_id: user!.ngo_id!, limit: 500 }), [user?.ngo_id], { pollMs: 30_000, live: true });
  const [view, setView] = useState<RescueView>('active');
  const [scheduling, setScheduling] = useState<Donation | null>(null);
  const [inspecting, setInspecting] = useState<Donation | null>(null);
  const [delivering, setDelivering] = useState<Donation | null>(null);
  const actions = useDonationActions((updated, id) => rescues.setData((list) => list?.map((d) => (d.id === id && updated ? updated : d))));

  const list = rescues.data ?? [];
  const visible = list
    .filter((d) => RESCUE_STATUSES[view].includes(d.status))
    .sort((a, b) => (view === 'active' ? a.pickup_deadline.localeCompare(b.pickup_deadline) : b.updated_at.localeCompare(a.updated_at)));
  const count = (v: RescueView) => list.filter((d) => RESCUE_STATUSES[v].includes(d.status)).length;

  return (
    <>
      <PageHeader title="My rescues" description="Donations your NGO has claimed. Each one goes: schedule pickup → check and pick up → confirm delivery." />
      <PickupInspectionModal
        donation={inspecting}
        busy={Boolean(inspecting && actions.isPending('pickup', inspecting.id))}
        onClose={() => setInspecting(null)}
        onSubmit={async (inspection) => {
          if (inspecting && (await actions.recordPickup(inspecting, inspection))) setInspecting(null);
        }}
      />
      <DeliveryConfirmModal
        donation={delivering}
        busy={Boolean(delivering && actions.isPending('deliver', delivering.id))}
        onClose={() => setDelivering(null)}
        onSubmit={async (people, notes) => {
          if (delivering && (await actions.confirmDelivery(delivering, people, notes))) setDelivering(null);
        }}
      />
      <div className="mb-4">
        <Tabs label="Rescue status" value={view} onChange={setView} items={[{ value: 'active', label: 'In progress', count: count('active') }, { value: 'done', label: 'Finished', count: count('done') }]} />
      </div>

      {rescues.error && !rescues.data ? (
        <ErrorState error={rescues.error} onRetry={rescues.reload} title="Could not load your rescues" />
      ) : rescues.loading && !rescues.data ? (
        <SkeletonRows rows={3} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Truck className="h-6 w-6" />}
          title={view === 'active' ? 'No rescues in progress' : 'No finished rescues yet'}
          description={view === 'active' ? 'Accept a donation from Available food to start a rescue.' : undefined}
          action={view === 'active' ? <Button onClick={() => navigate('/app')}>Browse available food</Button> : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {visible.map((d) => (
            <DonationCard
              key={d.id}
              donation={d}
              actions={
                <>
                  {(d.status === 'accepted' || d.status === 'pickup_scheduled') && (
                    <>
                      <Button size="sm" variant={d.status === 'accepted' ? 'primary' : 'secondary'} icon={<CalendarClock className="h-3.5 w-3.5" />} disabled={Boolean(actions.pending)} onClick={() => setScheduling(d)}>
                        {d.status === 'accepted' ? 'Schedule pickup' : 'Reschedule'}
                      </Button>
                      <Button size="sm" variant={d.status === 'pickup_scheduled' ? 'primary' : 'secondary'} icon={<Truck className="h-3.5 w-3.5" />} disabled={Boolean(actions.pending)} onClick={() => setInspecting(d)}>
                        Record pickup
                      </Button>
                    </>
                  )}
                  {d.status === 'picked_up' && (
                    <Button size="sm" icon={<CheckCircle2 className="h-3.5 w-3.5" />} disabled={Boolean(actions.pending)} onClick={() => setDelivering(d)}>
                      Confirm delivery
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => navigate(`/app/donations/${d.id}`)}>Details</Button>
                  {d.claimed_by_ngo?.pickupTime && d.status === 'pickup_scheduled' && (
                    <span className="self-center text-xs text-warm-700">Pickup {new Date(d.claimed_by_ngo.pickupTime).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                  )}
                </>
              }
            />
          ))}
        </div>
      )}

      <SchedulePickupModal
        donation={scheduling}
        busy={scheduling ? actions.isPending('schedule', scheduling.id) : false}
        onClose={() => setScheduling(null)}
        onSubmit={async (iso, fleet) => {
          if (scheduling && (await actions.schedule(scheduling, iso, fleet))) setScheduling(null);
        }}
      />
    </>
  );
}

// ----------------------------------------------------------------------------- NGO profile

export function NgoProfilePage() {
  const ngo = useMyNgo();
  const { addToast } = useApp();
  const [form, setForm] = useState({ contact_person: '', phone: '', availability: 'active' as NGOAvailability, active_drivers: '0', refrigerated_fleet: false, daily_quota_meals: '0', fleet_assigned: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!ngo.data) return;
    const n = ngo.data;
    setForm({
      contact_person: n.contact_person,
      phone: n.phone,
      availability: n.availability,
      active_drivers: String(n.active_drivers),
      refrigerated_fleet: n.refrigerated_fleet,
      daily_quota_meals: String(n.daily_quota_meals),
      fleet_assigned: n.fleet_assigned
    });
  }, [ngo.data]);

  if (ngo.error) return <ErrorState error={ngo.error} onRetry={ngo.reload} />;
  if (!ngo.data) return ngo.loading ? <Spinner label="Loading NGO profile" /> : <EmptyState title="No NGO linked to this account" />;
  const n = ngo.data;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateNgo(n.id, {
        contact_person: form.contact_person.trim(),
        phone: form.phone.trim(),
        availability: form.availability,
        active_drivers: Number(form.active_drivers),
        refrigerated_fleet: form.refrigerated_fleet,
        daily_quota_meals: Number(form.daily_quota_meals),
        fleet_assigned: form.fleet_assigned.trim()
      });
      ngo.setData(() => updated);
      addToast('success', 'Profile saved');
    } catch (err) {
      addToast('error', 'Could not save', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const verificationTone = n.verification_status === 'verified' ? 'success' : n.verification_status === 'pending' ? 'warning' : 'danger';

  return (
    <>
      <PageHeader title={n.name} description={n.address} actions={<Badge tone={verificationTone} dot>{n.verification_status === 'verified' ? 'Verified NGO' : n.verification_status === 'pending' ? 'Verification pending' : 'Verification declined'}</Badge>} />
      <NgoStatusAlert ngo={n} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card as="section" className="lg:col-span-2">
          <CardHeader title="Operations" description="Matching uses these values to suggest donations you can realistically collect." />
          <form onSubmit={save} className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
            <Field label="Availability">
              {(p) => (
                <select {...p} className="field-input" value={form.availability} onChange={(e) => setForm((f) => ({ ...f, availability: e.target.value as NGOAvailability }))}>
                  <option value="active">Active: accepting donations</option>
                  <option value="busy">Busy: limited capacity</option>
                  <option value="off-duty">Off-duty: not accepting</option>
                </select>
              )}
            </Field>
            <Field label="Meals per day capacity">
              {(p) => <input {...p} type="number" min="1" className="field-input" value={form.daily_quota_meals} onChange={(e) => setForm((f) => ({ ...f, daily_quota_meals: e.target.value }))} />}
            </Field>
            <Field label="Logistics contact">
              {(p) => <input {...p} className="field-input" value={form.contact_person} onChange={(e) => setForm((f) => ({ ...f, contact_person: e.target.value }))} />}
            </Field>
            <Field label="Phone">
              {(p) => <input {...p} type="tel" className="field-input" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />}
            </Field>
            <Field label="Active drivers">
              {(p) => <input {...p} type="number" min="0" className="field-input" value={form.active_drivers} onChange={(e) => setForm((f) => ({ ...f, active_drivers: e.target.value }))} />}
            </Field>
            <Field label="Default vehicle">
              {(p) => <input {...p} className="field-input" maxLength={120} value={form.fleet_assigned} onChange={(e) => setForm((f) => ({ ...f, fleet_assigned: e.target.value }))} />}
            </Field>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" className="h-4 w-4 rounded border-warm-400 text-forest-700" checked={form.refrigerated_fleet} onChange={(e) => setForm((f) => ({ ...f, refrigerated_fleet: e.target.checked }))} />
              Refrigerated transport available
            </label>
            <div className="sm:col-span-2">
              <Button type="submit" loading={saving}>Save changes</Button>
            </div>
          </form>
        </Card>
        <Card as="section">
          <CardHeader title="Accepted food" />
          <ul className="space-y-2 p-5 text-sm">
            {n.accepted_categories.map((c) => (
              <li key={c} className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-forest-600" aria-hidden />{c}</li>
            ))}
          </ul>
          <p className="border-t border-warm-100 px-5 py-3 text-xs text-warm-700">Contact an administrator to change accepted categories. Capacity: {formatNumber(n.daily_quota_meals)} meals/day.</p>
        </Card>
      </div>
    </>
  );
}
