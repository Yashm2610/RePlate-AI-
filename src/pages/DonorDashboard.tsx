import React, { useState } from 'react';
import { 
  Building2, 
  Plus, 
  TrendingUp, 
  PackageCheck, 
  Clock, 
  Sparkles, 
  ArrowUpRight, 
  Search, 
  ChevronRight, 
  AlertCircle,
  RotateCcw
} from 'lucide-react';
import { FoodDonation } from '../types';
import { DonationCard } from '../components/DonationCard';
import { useApp } from '../context/AppContext';

interface DonorDashboardProps {
  onOpenCreateModal: () => void;
  onSelectDonation: (donation: FoodDonation) => void;
  onTrackRescue: (donation: FoodDonation) => void;
}

export const DonorDashboard: React.FC<DonorDashboardProps> = ({
  onOpenCreateModal,
  onSelectDonation,
  onTrackRescue
}) => {
  const { donations, resetToSampleData } = useApp();
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortByDeadline, setSortByDeadline] = useState<string>('asc');

  // Statistics calculated dynamically from live state
  const activeDonations = donations.filter(d => ['available', 'accepted', 'pickup_scheduled'].includes(d.status));
  const pendingPickups = donations.filter(d => ['accepted', 'pickup_scheduled'].includes(d.status));
  const completedDonations = donations.filter(d => d.status === 'completed' || d.status === 'collected');
  
  const totalMeals = donations.reduce((sum, d) => sum + (d.estimatedMeals || 0), 0);
  const totalRescuedKg = donations.reduce((sum, d) => sum + (d.status === 'completed' || d.status === 'collected' ? (d.quantity * (d.unit.includes('kg') ? 1 : 1.2)) : 0), 0);
  const totalCarbon = donations.reduce((sum, d) => sum + (d.aiAnalysis?.carbonSavedKg || 0), 0);

  const filteredDonations = donations
    .filter(d => {
      const matchesCategory = filterCategory === 'all' || d.category === filterCategory;
      const matchesSearch = d.foodName.toLowerCase().includes(searchQuery.toLowerCase()) || 
                            d.donorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            d.id.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    })
    .sort((a, b) => {
      const timeA = new Date(a.pickupDeadline).getTime();
      const timeB = new Date(b.pickupDeadline).getTime();
      return sortByDeadline === 'asc' ? timeA - timeB : timeB - timeA;
    });

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-forest-900 via-forest-800 to-forest-950 p-6 sm:p-8 text-white shadow-premium">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-forest-700/60 text-emerald-300 text-xs font-semibold mb-3 border border-forest-600/50">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              Verified Commercial Food Donor
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight">
              L'Atelier Culinary & Banquet Group
            </h1>
            <p className="text-forest-200 text-sm mt-1 leading-relaxed">
              Real-time rescue console. Your commercial kitchen surpluses are automatically matched and dispatched to verified local pantries.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={onOpenCreateModal}
              className="px-5 py-3.5 bg-emerald-500 hover:bg-emerald-400 text-forest-950 rounded-2xl font-bold text-sm shadow-premium flex items-center gap-2 transition-transform duration-200 active:scale-95 group"
            >
              <Plus className="w-4 h-4 stroke-[2.5] group-hover:rotate-90 transition-transform" />
              Create Surplus Donation
            </button>
            <button
              onClick={resetToSampleData}
              title="Reset data to initial sample set"
              className="p-3 bg-white/10 hover:bg-white/20 text-white rounded-2xl border border-white/20 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="absolute -right-10 -bottom-10 w-72 h-72 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
      </div>

      {/* Metric Cards Row - Dynamically Calculated */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-warm-200/80 shadow-soft">
          <div className="flex items-center justify-between text-warm-600 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Active Rescues</span>
            <div className="w-8 h-8 rounded-xl bg-forest-50 text-forest-700 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold font-display text-forest-950">
            {activeDonations.length} <span className="text-xs font-normal text-warm-500">batches live</span>
          </div>
          <p className="text-xs text-warm-600 mt-1 flex items-center gap-1">
            <span className="text-emerald-700 font-semibold">{pendingPickups.length} scheduled</span> for pickup
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-warm-200/80 shadow-soft">
          <div className="flex items-center justify-between text-warm-600 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Food Rescued</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold font-display text-forest-950">
            {totalMeals.toLocaleString()} <span className="text-xs font-normal text-warm-500">meals capacity</span>
          </div>
          <p className="text-xs text-emerald-700 font-medium mt-1 flex items-center gap-1">
            <ArrowUpRight className="w-3.5 h-3.5" /> {completedDonations.length} successful deliveries
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-warm-200/80 shadow-soft">
          <div className="flex items-center justify-between text-warm-600 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Pending Pickups</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold font-display text-forest-950">
            {pendingPickups.length}
          </div>
          <p className="text-xs text-warm-600 mt-1">
            {pendingPickups.length > 0 ? 'Driver en route or assigned' : 'No pending pickups'}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-warm-200/80 shadow-soft">
          <div className="flex items-center justify-between text-warm-600 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Carbon Offset</span>
            <div className="w-8 h-8 rounded-xl bg-forest-50 text-forest-700 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold font-display text-forest-950">
            {totalCarbon.toFixed(1)} <span className="text-xs font-normal text-warm-500">kg CO₂e</span>
          </div>
          <p className="text-xs text-forest-700 font-medium mt-1">Calculated across {donations.length} records</p>
        </div>
      </div>

      {/* Active Batches & Quick Tracking Section */}
      <div className="bg-white rounded-3xl border border-warm-200/80 p-6 shadow-soft">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl font-display font-bold text-forest-950">Live Donations & Pickups</h2>
            <p className="text-xs text-warm-600 mt-0.5">Track driver dispatch status and inspection verification in real-time</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-warm-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search food item, ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-4 py-2 rounded-xl text-xs border border-warm-300 focus:border-forest-600 focus:outline-none bg-warm-50/50 w-44 sm:w-60"
              />
            </div>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs border border-warm-300 bg-white font-medium text-forest-900 focus:outline-none"
            >
              <option value="all">All Categories</option>
              <option value="Cooked Meals">Cooked Meals</option>
              <option value="Bakery & Pastry">Bakery & Pastry</option>
              <option value="Fresh Produce">Fresh Produce</option>
              <option value="Dairy & Refrigerated">Dairy & Refrigerated</option>
              <option value="Packaged & Canned">Packaged & Canned</option>
              <option value="Beverages">Beverages</option>
            </select>

            <select
              value={sortByDeadline}
              onChange={(e) => setSortByDeadline(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs border border-warm-300 bg-white font-medium text-forest-900 focus:outline-none"
            >
              <option value="asc">Deadline: Soonest first</option>
              <option value="desc">Deadline: Latest first</option>
            </select>
          </div>
        </div>

        {/* Grid of donations */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredDonations.map((donation) => (
            <DonationCard
              key={donation.id}
              donation={donation}
              onSelect={onSelectDonation}
              actionType="view"
            />
          ))}
        </div>

        {filteredDonations.length === 0 && (
          <div className="text-center py-16 bg-warm-50/50 rounded-2xl border border-dashed border-warm-200">
            <PackageCheck className="w-12 h-12 mx-auto mb-3 text-warm-400 opacity-60" />
            <h4 className="font-semibold text-forest-950 text-sm">No donations match current filter</h4>
            <p className="text-xs text-warm-600 mt-1">Try resetting the category filter or searching a different term.</p>
          </div>
        )}
      </div>

      {/* Donation History Table */}
      <div className="bg-white rounded-3xl border border-warm-200/80 p-6 shadow-soft overflow-hidden">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-lg font-display font-bold text-forest-950">Donation History & Audit Trail</h3>
            <p className="text-xs text-warm-600">Calculated directly from active local database records ({donations.length} total entries)</p>
          </div>
          <button 
            onClick={() => {
              const headers = 'ID,FoodName,Category,Quantity,Unit,Status,Meals,Date\n';
              const rows = donations.map(d => `"${d.id}","${d.foodName}","${d.category}",${d.quantity},"${d.unit}","${d.status}",${d.estimatedMeals},"${d.createdAt}"`).join('\n');
              const blob = new Blob([headers + rows], { type: 'text/csv' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `replate_audit_${Date.now()}.csv`;
              a.click();
            }}
            className="text-xs font-semibold text-forest-800 hover:text-forest-950 bg-forest-50 px-3 py-1.5 rounded-lg border border-forest-200"
          >
            Export CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-forest-950">
            <thead className="bg-warm-50/80 text-warm-700 font-semibold border-b border-warm-200">
              <tr>
                <th className="py-3 px-4">Donation ID</th>
                <th className="py-3 px-4">Item Details</th>
                <th className="py-3 px-4">Quantity</th>
                <th className="py-3 px-4">Matched Recipient</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-warm-100">
              {donations.map((item) => (
                <tr key={item.id} className="hover:bg-warm-50/50 transition-colors">
                  <td className="py-3.5 px-4 font-mono font-medium text-forest-700">
                    {item.id}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-forest-900">{item.foodName}</div>
                    <div className="text-warm-500 text-[11px]">{item.category}</div>
                  </td>
                  <td className="py-3.5 px-4 font-medium">
                    {item.quantity} {item.unit}
                  </td>
                  <td className="py-3.5 px-4 text-warm-700">
                    {item.claimedByNGO ? (
                      <span className="font-medium text-forest-800">{item.claimedByNGO.name}</span>
                    ) : (
                      <span className="text-warm-400 italic">Available on network</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="inline-block px-2.5 py-1 rounded-full text-[11px] font-semibold bg-forest-50 text-forest-800 border border-forest-200">
                      {item.status.replace('_', ' ').toUpperCase()}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      onClick={() => onTrackRescue(item)}
                      className="inline-flex items-center gap-1 font-semibold text-forest-800 hover:text-forest-950"
                    >
                      Track
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
