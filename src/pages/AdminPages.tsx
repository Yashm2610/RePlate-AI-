import { useMemo, useState } from 'react';
import { AlertOctagon, Building2, CheckCircle2, ClipboardList, Clock3, Search, ShieldCheck, Timer, Truck, XCircle } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { useResource } from '../hooks/useResource';
import { useDonationActions } from '../hooks/useDonationActions';
import { FOOD_CATEGORIES, type NGO, type RescueStatus, type VerificationStatus } from '../types';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, PageHeader, SkeletonRows, Stat, Tabs } from '../components/ui';
import { NumberTicker } from '../components/NumberTicker';
import { DeadlineText, StatusBadge, UrgencyBadge } from '../components/donation';
import { Link, navigate } from '../router';
import { ACTIVE_STATUSES, formatNumber, STATUS_META } from '../utils';

// ----------------------------------------------------------------------------- Overview

export function AdminOverviewPage() {
  const { addToast } = useApp();
  const stats = useResource(() => api.dashboardStats(), [], { pollMs: 60_000, live: true });
  const ngos = useResource(() => api.listNgos(), []);
  const urgent = useResource(() => api.listDonations({ status: 'available', urgency: 'critical', limit: 10 }), [], { pollMs: 30_000, live: true });
  const [sweeping, setSweeping] = useState(false);

  const pendingNgos = (ngos.data ?? []).filter((n) => n.verification_status === 'pending');

  const sweep = async () => {
    setSweeping(true);
    try {
      const result = await api.runExpirySweep();
      addToast('success', `Expiry check complete`, result.expired_count ? `${result.expired_count} overdue donation(s) marked expired.` : 'No overdue donations found.');
      stats.reload();
      urgent.reload();
    } catch (err) {
      addToast('error', 'Expiry check failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSweeping(false);
    }
  };

  const s = stats.data;
  return (
    <>
      <PageHeader
        title="Operations overview"
        description="Live platform state. Overdue donations are also expired automatically whenever lists are loaded."
        actions={<Button variant="secondary" icon={<Timer className="h-4 w-4" />} loading={sweeping} onClick={sweep}>Run expiry check</Button>}
      />
      {stats.error && !s ? (
        <ErrorState error={stats.error} onRetry={stats.reload} />
      ) : (
        <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Available donations" value={s ? <NumberTicker value={s.active_donations} /> : '–'} icon={<ClipboardList className="h-4 w-4" />} loading={!s} />
          <Stat label="Claimed, awaiting pickup" value={s ? <NumberTicker value={s.pending_pickups} /> : '–'} icon={<Truck className="h-4 w-4" />} loading={!s} />
          <Stat label="Completed rescues" value={s ? <NumberTicker value={s.completed_rescues} /> : '–'} icon={<CheckCircle2 className="h-4 w-4" />} loading={!s} />
          <Stat label="Meals in open donations" value={s ? <NumberTicker value={s.total_meals_capacity} /> : '–'} hint="Estimated from quantities" icon={<Clock3 className="h-4 w-4" />} loading={!s} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card as="section">
          <CardHeader
            title="Critical & unclaimed"
            description="Available donations the server rates critical."
            action={<Link to="/app/donations" className="text-sm font-semibold text-forest-700 hover:underline">All donations</Link>}
          />
          {urgent.loading && !urgent.data ? (
            <SkeletonRows rows={2} className="p-4" />
          ) : urgent.error && !urgent.data ? (
            <div className="p-4"><ErrorState error={urgent.error} onRetry={urgent.reload} /></div>
          ) : (urgent.data ?? []).length === 0 ? (
            <p className="p-5 text-sm text-warm-700">No critical donations waiting. 🎉</p>
          ) : (
            <ul className="divide-y divide-warm-100">
              {urgent.data!.map((d) => (
                <li key={d.id}>
                  <Link to={`/app/donations/${d.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-warm-50">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{d.food_name}</span>
                      <span className="block truncate text-xs text-warm-700">{d.donor_name} · {d.pickup_area || d.pickup_location}</span>
                    </span>
                    <DeadlineText donation={d} className="flex-none text-xs" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card as="section">
          <CardHeader
            title="NGOs awaiting verification"
            description="NGOs cannot accept donations until verified."
            action={<Link to="/app/ngos" className="text-sm font-semibold text-forest-700 hover:underline">Manage NGOs</Link>}
          />
          {ngos.loading && !ngos.data ? (
            <SkeletonRows rows={2} className="p-4" />
          ) : pendingNgos.length === 0 ? (
            <p className="p-5 text-sm text-warm-700">No pending applications.</p>
          ) : (
            <ul className="divide-y divide-warm-100">
              {pendingNgos.map((n) => (
                <li key={n.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{n.name}</span>
                    <span className="block truncate text-xs text-warm-700">{n.address}</span>
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => navigate('/app/ngos')}>Review</Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

// ----------------------------------------------------------------------------- Donations table

export function AdminDonationsPage() {
  const [status, setStatus] = useState<'all' | RescueStatus>('all');
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const donations = useResource(() => api.listDonations({ status, category, search: query, limit: 500 }), [status, category, query], { pollMs: 30_000, live: true });
  const actions = useDonationActions((updated, id) => donations.setData((list) => list?.map((d) => (d.id === id && updated ? updated : d))));

  return (
    <>
      <PageHeader title="Donations" description="Every donation on the platform, soonest deadline first." />
      <form
        className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(search.trim());
        }}
      >
        <label className="relative">
          <span className="sr-only">Search</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-warm-600" aria-hidden />
          <input className="field-input pl-9" placeholder="Search food, donor or ID, then press Enter" value={search} onChange={(e) => setSearch(e.target.value)} onBlur={() => setQuery(search.trim())} />
        </label>
        <label>
          <span className="sr-only">Status</span>
          <select className="field-input" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="all">All statuses</option>
            {(Object.keys(STATUS_META) as RescueStatus[]).map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
          </select>
        </label>
        <label>
          <span className="sr-only">Category</span>
          <select className="field-input" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">All categories</option>
            {FOOD_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
      </form>

      {donations.error && !donations.data ? (
        <ErrorState error={donations.error} onRetry={donations.reload} />
      ) : donations.loading && !donations.data ? (
        <SkeletonRows rows={5} />
      ) : (donations.data ?? []).length === 0 ? (
        <EmptyState icon={<ClipboardList className="h-6 w-6" />} title="No donations match" />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <caption className="sr-only">Donations</caption>
            <thead className="border-b border-warm-200 bg-warm-50 text-xs uppercase tracking-wide text-warm-700">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Donation</th>
                <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                <th scope="col" className="px-4 py-3 font-semibold">Deadline</th>
                <th scope="col" className="px-4 py-3 font-semibold">NGO</th>
                <th scope="col" className="px-4 py-3 font-semibold"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-warm-100">
              {donations.data!.map((d) => (
                <tr key={d.id} className="hover:bg-warm-50/60">
                  <td className="px-4 py-3">
                    <Link to={`/app/donations/${d.id}`} className="font-semibold hover:text-forest-700">{d.food_name}</Link>
                    <div className="text-xs text-warm-700">{d.donor_name} · {formatNumber(d.quantity, 1)} {d.unit} · <span className="font-mono">{d.id}</span></div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5"><StatusBadge status={d.status} />{d.status === 'available' && <UrgencyBadge urgency={d.urgency} />}</div>
                  </td>
                  <td className="px-4 py-3 text-xs"><DeadlineText donation={d} /></td>
                  <td className="px-4 py-3 text-xs">{d.claimed_by_ngo?.name ?? <span className="text-warm-600">–</span>}</td>
                  <td className="px-4 py-3 text-right">
                    {ACTIVE_STATUSES.includes(d.status) && (
                      <Button size="sm" variant="ghost" className="text-red-700 hover:bg-red-50" loading={actions.isPending('cancel', d.id)} onClick={() => {
                        if (window.confirm(`Cancel "${d.food_name}"? The donor and any claiming NGO should be informed.`)) actions.cancel(d);
                      }}>
                        Cancel
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}

// ----------------------------------------------------------------------------- NGO verification

export function AdminNgosPage() {
  const { addToast } = useApp();
  const ngos = useResource(() => api.listNgos(), []);
  const [view, setView] = useState<'pending' | 'verified' | 'rejected'>('pending');
  const [busy, setBusy] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c = { pending: 0, verified: 0, rejected: 0 };
    (ngos.data ?? []).forEach((n) => c[n.verification_status]++);
    return c;
  }, [ngos.data]);

  const setVerification = async (ngo: NGO, status: VerificationStatus) => {
    setBusy(`${ngo.id}:${status}`);
    try {
      const updated = await api.setNgoVerification(ngo.id, status);
      ngos.setData((list) => list?.map((n) => (n.id === ngo.id ? updated : n)));
      addToast('success', status === 'verified' ? 'NGO verified' : status === 'rejected' ? 'NGO declined' : 'Moved back to pending', ngo.name);
    } catch (err) {
      addToast('error', 'Could not update NGO', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const visible = (ngos.data ?? []).filter((n) => n.verification_status === view);

  return (
    <>
      <PageHeader title="NGOs" description="Check each organisation's details before verifying. Only verified NGOs can accept donations." />
      <div className="mb-4">
        <Tabs label="Verification status" value={view} onChange={setView} items={[
          { value: 'pending', label: 'Pending', count: counts.pending },
          { value: 'verified', label: 'Verified', count: counts.verified },
          { value: 'rejected', label: 'Declined', count: counts.rejected }
        ]} />
      </div>
      {ngos.error && !ngos.data ? (
        <ErrorState error={ngos.error} onRetry={ngos.reload} />
      ) : ngos.loading && !ngos.data ? (
        <SkeletonRows rows={3} />
      ) : visible.length === 0 ? (
        <EmptyState icon={<Building2 className="h-6 w-6" />} title={view === 'pending' ? 'No applications waiting' : 'Nothing here'} />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {visible.map((n) => (
            <Card key={n.id} as="article" className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-base font-semibold">{n.name}</h3>
                  <p className="text-sm text-warm-700">{n.address}</p>
                </div>
                <Badge tone={n.availability === 'active' ? 'success' : n.availability === 'busy' ? 'warning' : 'neutral'}>{n.availability}</Badge>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <dt className="text-warm-700">Contact</dt><dd className="truncate">{n.contact_person}</dd>
                <dt className="text-warm-700">Phone</dt><dd>{n.phone}</dd>
                <dt className="text-warm-700">Capacity</dt><dd>{formatNumber(n.daily_quota_meals)} meals/day</dd>
                <dt className="text-warm-700">Fleet</dt><dd>{n.active_drivers} driver(s){n.refrigerated_fleet ? ', refrigerated' : ''}</dd>
                <dt className="text-warm-700">Location</dt><dd>{n.latitude !== null ? 'Coordinates on file' : <span className="text-amber-800">No coordinates</span>}</dd>
              </dl>
              <p className="mt-2 text-xs text-warm-700">Accepts: {n.accepted_categories.join(', ')}</p>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-warm-100 pt-3">
                {n.verification_status !== 'verified' && (
                  <Button size="sm" icon={<ShieldCheck className="h-3.5 w-3.5" />} loading={busy === `${n.id}:verified`} disabled={Boolean(busy)} onClick={() => setVerification(n, 'verified')}>Verify</Button>
                )}
                {n.verification_status !== 'rejected' && (
                  <Button size="sm" variant="danger" icon={<XCircle className="h-3.5 w-3.5" />} loading={busy === `${n.id}:rejected`} disabled={Boolean(busy)} onClick={() => setVerification(n, 'rejected')}>
                    {n.verification_status === 'verified' ? 'Revoke' : 'Decline'}
                  </Button>
                )}
                {n.verification_status !== 'pending' && (
                  <Button size="sm" variant="ghost" icon={<AlertOctagon className="h-3.5 w-3.5" />} loading={busy === `${n.id}:pending`} disabled={Boolean(busy)} onClick={() => setVerification(n, 'pending')}>Move to pending</Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

