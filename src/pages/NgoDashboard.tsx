import React, { useState } from 'react';
import { 
  Search, 
  MapPin, 
  Sparkles, 
  Flame, 
  ShieldCheck, 
  CheckCircle2, 
  Clock, 
  Filter, 
  ArrowUpDown,
  Building2,
  PackageCheck
} from 'lucide-react';
import { FoodCategory, FoodDonation, UrgencyLevel } from '../types';
import { DonationCard } from '../components/DonationCard';
import { useApp } from '../context/AppContext';

interface NgoDashboardProps {
  onSelectDonation: (donation: FoodDonation) => void;
  onTrackRescue: (donation: FoodDonation) => void;
}

const CATEGORIES: ('All' | FoodCategory)[] = [
  'All',
  'Cooked Meals',
  'Bakery & Pastry',
  'Fresh Produce',
  'Dairy & Refrigerated',
  'Packaged & Canned',
  'Beverages'
];

export const NgoDashboard: React.FC<NgoDashboardProps> = ({
  onSelectDonation,
  onTrackRescue
}) => {
  const { donations, acceptDonation } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [urgencyFilter, setUrgencyFilter] = useState<string>('all');
  const [sortByDeadline, setSortByDeadline] = useState<string>('asc');
  const [maxDistance, setMaxDistance] = useState<number>(10);
  const [activeTab, setActiveTab] = useState<'available' | 'my_accepted'>('available');

  // NGO workflow requirement:
  // Available donations: status === 'available'
  // When accepted: donation disappears from available and appears in NGO's accepted donations!
  const availableDonations = donations.filter(d => d.status === 'available');
  const myAcceptedDonations = donations.filter(d => ['accepted', 'pickup_scheduled', 'collected', 'completed'].includes(d.status));

  // Urgent items needing rapid pickup
  const urgentDonations = availableDonations.filter(d => (d.urgency === 'critical' || d.urgency === 'high'));

  // AI Recommended donations
  const recommendedDonations = availableDonations.filter(d => (d.aiAnalysis?.freshnessScore || 0) > 90);

  // Filtered available list
  const filteredAvailable = availableDonations
    .filter(d => {
      const matchesSearch = d.foodName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            d.donorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            d.location.area.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = selectedCategory === 'All' || d.category === selectedCategory;
      const matchesUrgency = urgencyFilter === 'all' || d.urgency === urgencyFilter;
      const matchesDistance = (d.location.distanceMiles || 0) <= maxDistance;
      return matchesSearch && matchesCategory && matchesUrgency && matchesDistance;
    })
    .sort((a, b) => {
      const timeA = new Date(a.pickupDeadline).getTime();
      const timeB = new Date(b.pickupDeadline).getTime();
      return sortByDeadline === 'asc' ? timeA - timeB : timeB - timeA;
    });

  const handleClaimAndTrack = (donation: FoodDonation) => {
    acceptDonation(donation.id);
    // Switch to accepted tab or open tracking
    setActiveTab('my_accepted');
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Top Banner */}
      <div className="bg-white rounded-3xl border border-warm-200/80 p-6 sm:p-8 shadow-soft">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-3 py-1 rounded-full bg-forest-100 text-forest-800 text-xs font-semibold">
                NGO Food Distribution Portal
              </span>
              <span className="flex items-center gap-1 text-xs text-emerald-700 font-semibold bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                <ShieldCheck className="w-3.5 h-3.5" />
                Verified Relief Agency
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-forest-950">
              City Bread & Shelter Relief
            </h1>
            <p className="text-warm-700 text-sm mt-1 max-w-xl">
              Live rescue grid. Connect directly with food donors, accept urgent payloads, and monitor cold-chain chain of custody.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="p-3 bg-warm-50 rounded-2xl border border-warm-200 text-center">
              <div className="text-xs text-warm-600 font-medium">Available Network Batches</div>
              <div className="text-lg font-bold font-display text-forest-950">
                {availableDonations.length} <span className="text-xs font-normal text-warm-500">unclaimed</span>
              </div>
            </div>

            <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200 text-center">
              <div className="text-xs text-emerald-800 font-medium">My Rescues In Progress</div>
              <div className="text-lg font-bold font-display text-emerald-900">
                {myAcceptedDonations.length} <span className="text-xs font-normal text-emerald-700">active</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Mode Switcher: Browse Available vs My Accepted Rescues */}
      <div className="flex items-center gap-3 border-b border-warm-200 pb-3">
        <button
          onClick={() => setActiveTab('available')}
          className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'available'
              ? 'bg-forest-900 text-white shadow-md'
              : 'bg-warm-100/80 text-warm-700 hover:bg-warm-200'
          }`}
        >
          <span>Available Food Donations</span>
          <span className={`px-2 py-0.5 rounded-full text-[11px] ${
            activeTab === 'available' ? 'bg-forest-700 text-emerald-300' : 'bg-warm-200 text-warm-800'
          }`}>
            {availableDonations.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('my_accepted')}
          className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'my_accepted'
              ? 'bg-forest-900 text-white shadow-md'
              : 'bg-warm-100/80 text-warm-700 hover:bg-warm-200'
          }`}
        >
          <span>My Accepted Rescues</span>
          <span className={`px-2 py-0.5 rounded-full text-[11px] ${
            activeTab === 'my_accepted' ? 'bg-forest-700 text-emerald-300' : 'bg-warm-200 text-warm-800'
          }`}>
            {myAcceptedDonations.length}
          </span>
        </button>
      </div>

      {activeTab === 'available' ? (
        <>
          {/* Urgent Food Alert Section */}
          {urgentDonations.length > 0 && (
            <div className="bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-amber-500/10 border border-amber-300/80 rounded-3xl p-6 shadow-soft">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-sm">
                    <Flame className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-display font-bold text-amber-950">
                      Critical Rescue Alerts ({urgentDonations.length})
                    </h2>
                    <p className="text-xs text-amber-800">
                      Perishable items expiring soon. Immediate acceptance recommended.
                    </p>
                  </div>
                </div>

                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 bg-amber-100/80 px-3 py-1 rounded-full border border-amber-300">
                  <Clock className="w-3.5 h-3.5" />
                  High Priority
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {urgentDonations.map(donation => (
                  <DonationCard
                    key={donation.id}
                    donation={donation}
                    onSelect={onSelectDonation}
                    onClaim={handleClaimAndTrack}
                    actionType="claim"
                  />
                ))}
              </div>
            </div>
          )}

          {/* AI Recommended Section */}
          {recommendedDonations.length > 0 && (
            <div className="bg-forest-900 text-white rounded-3xl p-6 sm:p-7 shadow-premium relative overflow-hidden">
              <div className="flex items-center justify-between mb-4 relative z-10">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-400/30">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-display font-bold text-white">
                      RePlate AI Smart Recommendations
                    </h2>
                    <p className="text-xs text-forest-300">
                      Ranked by freshness index, proximity to your depot, and cold-chain compliance.
                    </p>
                  </div>
                </div>
                <span className="text-xs text-emerald-400 font-medium">90%+ Freshness Rating</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 relative z-10">
                {recommendedDonations.slice(0, 3).map(donation => (
                  <div 
                    key={donation.id}
                    onClick={() => onSelectDonation(donation)}
                    className="bg-white/10 hover:bg-white/15 border border-white/15 rounded-2xl p-4 cursor-pointer transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span className="px-2 py-0.5 rounded bg-emerald-400/20 text-emerald-300 font-semibold text-[11px]">
                          {donation.category}
                        </span>
                        <span className="text-forest-200">{donation.location.distanceMiles} mi away</span>
                      </div>
                      <h4 className="font-semibold text-white text-sm line-clamp-1 mb-1">{donation.foodName}</h4>
                      <p className="text-xs text-forest-300 line-clamp-2">{donation.description}</p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                      <span className="font-bold text-emerald-300">~{donation.estimatedMeals} Meals</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleClaimAndTrack(donation);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-forest-950 font-bold transition-colors"
                      >
                        Accept Rescue
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Main Browse & Filters Section */}
          <div className="bg-white rounded-3xl border border-warm-200/80 p-6 sm:p-8 shadow-soft space-y-6">
            <div>
              <h2 className="text-xl font-display font-bold text-forest-950">Available Food Surplus Radar</h2>
              <p className="text-xs text-warm-600 mt-0.5">Explore community donations, filter by urgency, and claim before deadline</p>
            </div>

            {/* Filter Controls Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-warm-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search by food name, donor company, or neighborhood..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl text-xs border border-warm-300 focus:border-forest-600 focus:outline-none bg-warm-50/40"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={urgencyFilter}
                  onChange={(e) => setUrgencyFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl text-xs border border-warm-300 bg-white font-medium text-forest-900 focus:outline-none"
                >
                  <option value="all">Any Urgency</option>
                  <option value="critical">Critical (&lt; 2 hrs)</option>
                  <option value="high">High (&lt; 4 hrs)</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>

                <select
                  value={sortByDeadline}
                  onChange={(e) => setSortByDeadline(e.target.value)}
                  className="px-3 py-2 rounded-xl text-xs border border-warm-300 bg-white font-medium text-forest-900 focus:outline-none"
                >
                  <option value="asc">Deadline: Soonest first</option>
                  <option value="desc">Deadline: Latest first</option>
                </select>

                <div className="flex items-center gap-2 text-xs text-warm-700 bg-warm-50 px-3 py-2 rounded-xl border border-warm-300">
                  <MapPin className="w-3.5 h-3.5 text-forest-700" />
                  <span>Radius: <strong>{maxDistance} mi</strong></span>
                  <input
                    type="range"
                    min="1"
                    max="25"
                    value={maxDistance}
                    onChange={(e) => setMaxDistance(Number(e.target.value))}
                    className="w-20 accent-forest-700"
                  />
                </div>
              </div>
            </div>

            {/* Category Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              {CATEGORIES.map(category => (
                <button
                  key={category}
                  onClick={() => setSelectedCategory(category)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                    selectedCategory === category
                      ? 'bg-forest-800 text-white shadow-sm'
                      : 'bg-warm-100/80 text-forest-900 hover:bg-warm-200'
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>

            {/* Available Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredAvailable.map((donation) => (
                <DonationCard
                  key={donation.id}
                  donation={donation}
                  onSelect={onSelectDonation}
                  onClaim={handleClaimAndTrack}
                  actionType="claim"
                />
              ))}
            </div>

            {filteredAvailable.length === 0 && (
              <div className="text-center py-16 text-warm-500 bg-warm-50/50 rounded-2xl border border-dashed border-warm-200">
                <PackageCheck className="w-10 h-10 mx-auto mb-2 text-warm-400" />
                <h4 className="font-semibold text-forest-900 text-sm">No available donations currently match</h4>
                <p className="text-xs text-warm-600 mt-1">All live items may have been claimed or filtered out.</p>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Accepted Rescues Tab */
        <div className="bg-white rounded-3xl border border-warm-200/80 p-6 sm:p-8 shadow-soft space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-display font-bold text-forest-950">My Accepted Food Rescues</h2>
              <p className="text-xs text-warm-600 mt-0.5">Donations assigned to City Bread & Shelter Relief logistics</p>
            </div>
            <span className="text-xs font-semibold px-3 py-1 bg-emerald-50 text-emerald-800 rounded-full border border-emerald-200">
              {myAcceptedDonations.length} Active Missions
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {myAcceptedDonations.map((donation) => (
              <DonationCard
                key={donation.id}
                donation={donation}
                onSelect={onSelectDonation}
                onClaim={() => onTrackRescue(donation)}
                actionType="track"
              />
            ))}
          </div>

          {myAcceptedDonations.length === 0 && (
            <div className="text-center py-16 bg-warm-50/50 rounded-2xl border border-dashed border-warm-200">
              <PackageCheck className="w-12 h-12 mx-auto mb-3 text-warm-400 opacity-60" />
              <h4 className="font-semibold text-forest-950 text-sm">No accepted rescues yet</h4>
              <p className="text-xs text-warm-600 mt-1">Switch to the "Available Food Donations" tab and click "Claim Rescue" on any item.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
