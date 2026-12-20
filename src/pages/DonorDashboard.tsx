import { useMemo, useState } from 'react';
import { CheckCircle2, Clock3, PackagePlus, Pencil, Truck, Utensils, XCircle } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { useResource } from '../hooks/useResource';
import { useDonationActions } from '../hooks/useDonationActions';
import type { Donation, RescueStatus } from '../types';
import { Button, EmptyState, ErrorState, Modal, PageHeader, SkeletonRows, Stat, Tabs } from '../components/ui';
import { NumberTicker } from '../components/NumberTicker';
import { DonationCard } from '../components/donation';
import { DonationFormModal } from '../components/DonationFormModal';
import { navigate } from '../router';
import { ACTIVE_STATUSES, formatNumber } from '../utils';

type View = 'active' | 'progress' | 'history';
const VIEW_STATUSES: Record<View, RescueStatus[]> = {
  active: ['available', 'matched'],
  progress: ['accepted', 'pickup_scheduled', 'picked_up'],
  history: ['delivered', 'rejected', 'cancelled', 'expired']
};

export function DonorDashboard() {
  const { user } = useApp();
  const donations = useResource(() => api.listDonations({ donor_id: user!.id, limit: 500 }), [user?.id], { pollMs: 30_000, live: true });
  const [view, setView] = useState<View>('active');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Donation | undefined>();
  const [confirmCancel, setConfirmCancel] = useState<Donation | null>(null);

  const replace = (updated: Donation | null, id: string) =>
    donations.setData((list) => list?.map((d) => (d.id === id && updated ? updated : d)));
  const actions = useDonationActions(replace);

  const list = donations.data ?? [];
  const counts = useMemo(() => {
    const by = (statuses: RescueStatus[]) => list.filter((d) => statuses.includes(d.status));
    const completed = by(['delivered']);
    return {
      active: by(VIEW_STATUSES.active).length,
      progress: by(VIEW_STATUSES.progress).length,
      history: by(VIEW_STATUSES.history).length,
      completed: completed.length,
      mealsCompleted: completed.reduce((sum, d) => sum + d.estimated_meals, 0)
    };
  }, [list]);

  const visible = list
    .filter((d) => VIEW_STATUSES[view].includes(d.status))
    .sort((a, b) => (view === 'history' ? b.updated_at.localeCompare(a.updated_at) : a.pickup_deadline.localeCompare(b.pickup_deadline)));

  const openCreate = () => {
    setEditing(undefined);
    setFormOpen(true);
  };

  return (
    <>
      <PageHeader
        eyebrow={user?.organization}
        title="My donations"
        description="Post surplus food and follow each pickup through to delivery."
        actions={<Button icon={<PackagePlus className="h-4 w-4" />} onClick={openCreate}>Post surplus food</Button>}
      />

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Waiting for an NGO" value={<NumberTicker value={counts.active} />} icon={<Clock3 className="h-4 w-4" />} loading={donations.loading && !donations.data} />
        <Stat label="Pickups in progress" value={<NumberTicker value={counts.progress} />} icon={<Truck className="h-4 w-4" />} loading={donations.loading && !donations.data} />
        <Stat label="Delivered rescues" value={<NumberTicker value={counts.completed} />} icon={<CheckCircle2 className="h-4 w-4" />} loading={donations.loading && !donations.data} />
        <Stat
          label="Meals rescued"
          value={formatNumber(counts.mealsCompleted)}
          hint="Estimated from quantity, delivered rescues only"
          icon={<Utensils className="h-4 w-4" />}
          loading={donations.loading && !donations.data}
        />
      </div>

      <div className="mb-4">
        <Tabs
          label="Donation status"
          value={view}
          onChange={setView}
          items={[
            { value: 'active', label: 'Available', count: counts.active },
            { value: 'progress', label: 'In progress', count: counts.progress },
            { value: 'history', label: 'History', count: counts.history }
          ]}
        />
      </div>

      {donations.error && !donations.data ? (
        <ErrorState error={donations.error} onRetry={donations.reload} title="Could not load your donations" />
      ) : donations.loading && !donations.data ? (
        <SkeletonRows rows={3} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<PackagePlus className="h-6 w-6" />}
          title={view === 'active' ? 'Nothing waiting for pickup' : view === 'progress' ? 'No pickups in progress' : 'No past donations yet'}
          description={view === 'active' ? 'Post surplus food and nearby verified NGOs will be able to claim it.' : undefined}
          action={view === 'active' ? <Button onClick={openCreate}>Post surplus food</Button> : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {visible.map((d) => (
            <DonationCard
              key={d.id}
              donation={d}
              showDonor={false}
              actions={
                <>
                  <Button size="sm" variant="secondary" onClick={() => navigate(`/app/donations/${d.id}`)}>View details</Button>
                  {d.status === 'available' && (
                    <Button size="sm" variant="ghost" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => { setEditing(d); setFormOpen(true); }}>
                      Edit
                    </Button>
                  )}
                  {ACTIVE_STATUSES.includes(d.status) && (
                    <Button size="sm" variant="ghost" className="text-red-700 hover:bg-red-50" icon={<XCircle className="h-3.5 w-3.5" />} onClick={() => setConfirmCancel(d)}>
                      Cancel
                    </Button>
                  )}
                </>
              }
            />
          ))}
        </div>
      )}

      <DonationFormModal
        open={formOpen}
        donation={editing}
        onClose={() => setFormOpen(false)}
        onSaved={(saved) => {
          setFormOpen(false);
          donations.setData((list) => (editing ? list?.map((d) => (d.id === saved.id ? saved : d)) : [saved, ...(list ?? [])]));
          setView('active');
        }}
      />

      <Modal
        open={Boolean(confirmCancel)}
        onClose={() => setConfirmCancel(null)}
        title="Cancel this donation?"
        description={confirmCancel?.food_name}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmCancel(null)}>Keep it</Button>
            <Button
              variant="danger"
              loading={confirmCancel ? actions.isPending('cancel', confirmCancel.id) : false}
              onClick={async () => {
                if (confirmCancel) await actions.cancel(confirmCancel);
                setConfirmCancel(null);
              }}
            >
              Cancel donation
            </Button>
          </>
        }
      >
        <p className="text-sm text-warm-800">
          {confirmCancel?.claimed_by_ngo
            ? `${confirmCancel.claimed_by_ngo.name} has already claimed this donation. Please let them know before cancelling.`
            : 'NGOs will no longer see it. The record stays in your history.'}
        </p>
      </Modal>
    </>
  );
}
