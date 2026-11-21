import React, { useState } from 'react';
import { 
  Radar, 
  Flame, 
  AlertTriangle, 
  Sparkles, 
  Clock, 
  ShieldCheck, 
  Building2, 
  CheckCircle2, 
  ArrowRight, 
  Filter, 
  TrendingUp, 
  ArrowUpRight,
  Layers,
  ChevronRight,
  Check,
  Zap,
  Info
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildRescueRadarQueue, RadarQueueItem, RadarRiskLevel } from '../engine/rescueRadar';
import { FoodDonation } from '../types';
import { getStatusBadge } from '../utils';

interface RescueRadarDashboardProps {
  onSelectDonation: (donation: FoodDonation) => void;
  onTrackRescue: (donation: FoodDonation) => void;
}

export const RescueRadarDashboard: React.FC<RescueRadarDashboardProps> = ({
  onSelectDonation,
  onTrackRescue
}) => {
  const { donations, acceptDonation } = useApp();

  const [selectedRiskFilter, setSelectedRiskFilter] = useState<'all' | 'critical' | 'high' | 'available'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedItem, setSelectedItem] = useState<RadarQueueItem | null>(null);

  // Build Radar Queue from real live application data
  const { queue, metrics } = buildRescueRadarQueue(donations);

  // Filtered Queue
  const filteredQueue = queue.filter((item) => {
    if (selectedCategory !== 'all' && item.donation.category !== selectedCategory) {
      return false;
    }
    if (selectedRiskFilter === 'critical') return item.riskLevel === 'critical_risk';
    if (selectedRiskFilter === 'high') return item.riskLevel === 'high_risk' || item.riskLevel === 'critical_risk';
    if (selectedRiskFilter === 'available') return item.donation.status === 'available';
    return true;
  });

  const criticalQueue = queue.filter(q => q.riskLevel === 'critical_risk' && q.donation.status !== 'completed');

  // Default active selection to first critical item or first item
  const activeFocusItem = selectedItem || criticalQueue[0] || queue[0];

  const handleQuickRescue = (donation: FoodDonation) => {
    acceptDonation(donation.id);
  };

  const getRiskBadge = (level: RadarRiskLevel) => {
    switch (level) {
      case 'critical_risk':
        return {
          label: 'CRITICAL RISK',
          bg: 'bg-amber-100 text-amber-900 border-amber-300 ring-1 ring-amber-400/40',
          dot: 'bg-amber-500'
        };
      case 'high_risk':
        return {
          label: 'HIGH RISK',
          bg: 'bg-orange-50 text-orange-900 border-orange-200',
          dot: 'bg-orange-500'
        };
      case 'moderate_risk':
        return {
          label: 'MODERATE RISK',
          bg: 'bg-emerald-50 text-emerald-900 border-emerald-200',
          dot: 'bg-emerald-500'
        };
      default:
        return {
          label: 'SAFE WINDOW',
          bg: 'bg-forest-50 text-forest-800 border-forest-200',
          dot: 'bg-forest-600'
        };
    }
  };

  return (
    <div className="space-y-8 pb-12 animate-in fade-in duration-300">
      {/* 1. Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-forest-950 via-forest-900 to-forest-950 p-6 sm:p-8 text-white shadow-premium">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold mb-3 border border-emerald-400/30">
              <Radar className="w-3.5 h-3.5 text-emerald-400 animate-spin" style={{ animationDuration: '6s' }} />
              Live Autonomous Decision-Support Engine
            </div>
            <h1 className="text-2xl sm:text-4xl font-display font-extrabold tracking-tight">
              Rescue Radar™ Intelligence Console
            </h1>
            <p className="text-forest-200 text-sm mt-1.5 leading-relaxed">
              Continuously evaluates perishability decay, transit latency, and NGO readiness across all {donations.length} live records to prevent landfill waste before it happens.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-white/10 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/10 text-center">
              <span className="text-[11px] text-forest-300 uppercase block font-semibold">Immediate Risk</span>
              <span className="text-2xl font-bold font-display text-amber-400">
                {metrics.mealsAtImmediateRisk.toLocaleString()} <span className="text-xs font-normal text-white">meals</span>
              </span>
            </div>

            <div className="bg-emerald-500/20 backdrop-blur-md px-4 py-3 rounded-2xl border border-emerald-400/30 text-center">
              <span className="text-[11px] text-emerald-300 uppercase block font-semibold">Avg Opportunity</span>
              <span className="text-2xl font-bold font-display text-emerald-300">
                {metrics.avgOpportunityScore}%
              </span>
            </div>
          </div>
        </div>

        {/* Ambient glow */}
        <div className="absolute -right-16 -top-16 w-80 h-80 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
      </div>

      {/* 2. Radar Metric Indicators (Actual Calculated Application Data) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-warm-200/80 shadow-soft">
          <div className="flex items-center justify-between text-warm-600 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Critical at Risk</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <Flame className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-bold font-display text-forest-950">
            {metrics.criticalAtRisk} <span className="text-xs font-normal text-warm-500">batches</span>
          </div>
          <p className="text-xs text-amber-800 font-medium mt-1">
            &lt; 2 hours remaining before cutoff
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-warm-200/80 shadow-soft">
          <div className="flex items-center justify-between text-warm-600 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">High Priority Queue</span>
            <div className="w-8 h-8 rounded-xl bg-forest-50 text-forest-700 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-bold font-display text-forest-950">
            {metrics.highPriority} <span className="text-xs font-normal text-warm-500">queued</span>
          </div>
          <p className="text-xs text-forest-700 font-medium mt-1">
            Perishable commercial surpluses
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-warm-200/80 shadow-soft">
          <div className="flex items-center justify-between text-warm-600 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">NGO Readiness</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-bold font-display text-forest-950">
            {metrics.availableMatchesCount} <span className="text-xs font-normal text-warm-500">covered</span>
          </div>
          <p className="text-xs text-emerald-700 font-medium mt-1 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> High compatibility matched
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-warm-200/80 shadow-soft">
          <div className="flex items-center justify-between text-warm-600 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Active Batches</span>
            <div className="w-8 h-8 rounded-xl bg-warm-100 text-warm-700 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-bold font-display text-forest-950">
            {metrics.totalMonitored} <span className="text-xs font-normal text-warm-500">in memory</span>
          </div>
          <p className="text-xs text-warm-600 mt-1">
            Live telemetry sync active
          </p>
        </div>
      </div>

      {/* 3. Deep Decision Support Showcase: Active Focus Card */}
      {activeFocusItem && (
        <div className="bg-white rounded-3xl border-2 border-forest-800/80 p-6 sm:p-8 shadow-premium">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6 pb-6 border-b border-warm-200">
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span className="px-3 py-1 rounded-full bg-forest-900 text-white text-xs font-mono font-bold flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-emerald-400" />
                  RADAR TOP TARGET
                </span>
                <span className={`px-3 py-1 rounded-full border text-xs font-bold flex items-center gap-1.5 ${getRiskBadge(activeFocusItem.riskLevel).bg}`}>
                  <span className={`w-2 h-2 rounded-full ${getRiskBadge(activeFocusItem.riskLevel).dot} badge-pulse`} />
                  {getRiskBadge(activeFocusItem.riskLevel).label}
                </span>
                <span className="text-xs font-medium text-warm-500">
                  ID: {activeFocusItem.donation.id}
                </span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-display font-bold text-forest-950 leading-tight">
                {activeFocusItem.donation.foodName}
              </h2>
              <p className="text-xs text-warm-600 mt-1 flex items-center gap-2">
                <span className="font-semibold text-forest-900">{activeFocusItem.donation.donorName}</span>
                <span>•</span>
                <span>{activeFocusItem.donation.quantity} {activeFocusItem.donation.unit}</span>
                <span>•</span>
                <span className="text-emerald-700 font-bold">~{activeFocusItem.donation.estimatedMeals} meals</span>
              </p>

              {/* Urgency Reason Callout */}
              <div className="mt-4 p-3.5 rounded-2xl bg-warm-50 border border-warm-200/80 text-xs text-forest-950 space-y-1">
                <span className="font-bold text-warm-500 uppercase tracking-wider text-[10px] block">
                  Root Cause of Urgency:
                </span>
                <p className="text-warm-800 font-medium leading-relaxed">
                  {activeFocusItem.urgencyReason}
                </p>
              </div>
            </div>

            {/* Rescue Opportunity Score Box */}
            <div className="bg-forest-950 text-white p-5 rounded-2xl border border-forest-800 sm:w-80 shrink-0 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-forest-300 font-semibold uppercase tracking-wider">
                  Opportunity Score
                </span>
                <span className="text-3xl font-display font-extrabold text-emerald-400">
                  {activeFocusItem.opportunityScore}
                  <span className="text-xs text-forest-400 font-normal">/100</span>
                </span>
              </div>

              {/* Transparent contributing factors */}
              <div className="space-y-2 pt-2 border-t border-white/10 text-xs">
                <div className="flex justify-between">
                  <span className="text-forest-300">Time Feasibility:</span>
                  <strong className="text-white font-mono">{activeFocusItem.factors.timeFeasibility}/30</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-forest-300">NGO Availability:</span>
                  <strong className="text-white font-mono">{activeFocusItem.factors.ngoAvailability}/25</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-forest-300">Volume Impact:</span>
                  <strong className="text-white font-mono">{activeFocusItem.factors.volumeImpact}/25</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-forest-300">Cold-Chain Readiness:</span>
                  <strong className="text-white font-mono">{activeFocusItem.factors.handlingReadiness}/20</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Action Recommendation & One-Click Execution */}
          <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-forest-100 text-forest-800 flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-5 h-5 text-forest-700" />
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-forest-700 block">
                  Prescriptive Radar Recommendation:
                </span>
                <p className="text-sm font-semibold text-forest-950">
                  "{activeFocusItem.recommendedAction}"
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {activeFocusItem.donation.status === 'available' ? (
                <button
                  onClick={() => handleQuickRescue(activeFocusItem.donation)}
                  className="px-5 py-3 bg-forest-800 hover:bg-forest-900 text-white rounded-xl text-xs font-bold shadow-premium flex items-center gap-2 transition-transform active:scale-95"
                >
                  <Check className="w-4 h-4" />
                  Execute Quick Claim
                </button>
              ) : (
                <button
                  onClick={() => onTrackRescue(activeFocusItem.donation)}
                  className="px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-premium flex items-center gap-2 transition-transform active:scale-95"
                >
                  <TrendingUp className="w-4 h-4" />
                  Track Live Telemetry
                </button>
              )}

              <button
                onClick={() => onSelectDonation(activeFocusItem.donation)}
                className="px-4 py-3 rounded-xl border border-warm-300 hover:bg-warm-100 text-forest-900 text-xs font-bold transition-colors"
              >
                Inspect Analysis
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Priority Queue Table / List */}
      <div className="bg-white rounded-3xl border border-warm-200/80 p-6 sm:p-8 shadow-soft space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-xl font-display font-bold text-forest-950">
              Ranked Rescue Priority Queue
            </h3>
            <p className="text-xs text-warm-600 mt-0.5">
              Ranked dynamically by deadline cutoff, perishability risk, and salvage feasibility
            </p>
          </div>

          {/* Radar Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSelectedRiskFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                selectedRiskFilter === 'all'
                  ? 'bg-forest-800 text-white'
                  : 'bg-warm-100 text-warm-700 hover:bg-warm-200'
              }`}
            >
              All Batches ({queue.length})
            </button>
            <button
              onClick={() => setSelectedRiskFilter('critical')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 ${
                selectedRiskFilter === 'critical'
                  ? 'bg-amber-500 text-white'
                  : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              Critical Only ({metrics.criticalAtRisk})
            </button>
            <button
              onClick={() => setSelectedRiskFilter('available')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                selectedRiskFilter === 'available'
                  ? 'bg-forest-800 text-white'
                  : 'bg-warm-100 text-warm-700 hover:bg-warm-200'
              }`}
            >
              Unclaimed Only
            </button>
          </div>
        </div>

        {/* The Priority Queue Feed */}
        <div className="space-y-3">
          {filteredQueue.map((item, index) => {
            const riskBadge = getRiskBadge(item.riskLevel);
            const statusInfo = getStatusBadge(item.donation.status);
            const isSelected = activeFocusItem?.donation.id === item.donation.id;

            return (
              <div
                key={item.donation.id}
                onClick={() => setSelectedItem(item)}
                className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  isSelected
                    ? 'bg-forest-50/80 border-forest-400 ring-2 ring-forest-400/20 shadow-md'
                    : 'bg-warm-50/40 border-warm-200/80 hover:bg-white hover:border-forest-300'
                }`}
              >
                {/* Left: Rank & Info */}
                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 rounded-xl bg-warm-200/80 text-forest-900 flex items-center justify-center font-display font-extrabold text-xs shrink-0 mt-0.5">
                    #{index + 1}
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border flex items-center gap-1 ${riskBadge.bg}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${riskBadge.dot}`} />
                        {riskBadge.label}
                      </span>
                      <span className="text-xs font-mono text-warm-500">
                        {item.donation.id}
                      </span>
                      <span className="text-xs text-warm-400">•</span>
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${statusInfo.color}`}>
                        {statusInfo.label}
                      </span>
                    </div>

                    <h4 className="font-display font-bold text-forest-950 text-base">
                      {item.donation.foodName}
                    </h4>

                    <p className="text-xs text-warm-600 flex items-center gap-2">
                      <span className="font-semibold text-forest-900">{item.donation.donorName}</span>
                      <span>•</span>
                      <span>{item.donation.quantity} {item.donation.unit}</span>
                      <span>•</span>
                      <span className="text-emerald-700 font-semibold">~{item.donation.estimatedMeals} meals</span>
                      <span>•</span>
                      <span className="text-amber-800 font-semibold">
                        {item.hoursRemaining > 0 ? `${item.hoursRemaining}h left` : 'Expired'}
                      </span>
                    </p>

                    <p className="text-xs text-warm-700 italic pt-1">
                      → {item.recommendedAction}
                    </p>
                  </div>
                </div>

                {/* Right: Score & Quick Action */}
                <div className="flex items-center justify-between md:justify-end gap-5 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-warm-200">
                  <div className="text-right">
                    <span className="text-[10px] text-warm-500 font-semibold block uppercase">
                      Opportunity
                    </span>
                    <span className="text-2xl font-display font-extrabold text-forest-950">
                      {item.opportunityScore}%
                    </span>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectDonation(item.donation);
                    }}
                    className="px-3.5 py-2 bg-white hover:bg-forest-50 text-forest-800 rounded-xl text-xs font-bold border border-warm-300 transition-colors flex items-center gap-1.5"
                  >
                    <span>Inspect</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}

          {filteredQueue.length === 0 && (
            <div className="text-center py-12 text-warm-500">
              <ShieldCheck className="w-12 h-12 mx-auto mb-2 text-emerald-600" />
              <h4 className="font-semibold text-forest-900 text-sm">No items in this risk tier</h4>
              <p className="text-xs text-warm-600 mt-1">All monitored payloads are outside critical cutoff windows.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

