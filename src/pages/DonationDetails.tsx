import React, { useState } from 'react';
import { 
  Building2, 
  MapPin, 
  Clock, 
  Sparkles, 
  ShieldCheck, 
  AlertTriangle,
  HeartHandshake, 
  CheckCircle2, 
  Truck, 
  ArrowLeft, 
  Layers,
  Thermometer,
  RotateCcw,
  Check,
  ChevronRight,
  Info
} from 'lucide-react';
import { FoodDonation } from '../types';
import { formatTimeLeft, getUrgencyBadgeColor, getStatusBadge } from '../utils';
import { useApp } from '../context/AppContext';
import { calculateFoodUrgency, UrgencyAnalysisResult } from '../engine/urgencyEngine';
import { rankNGOsForDonation, NGOMatchResult } from '../engine/matchingEngine';

interface DonationDetailsProps {
  donation: FoodDonation;
  onBack: () => void;
  onTrackRescue?: (donation: FoodDonation) => void;
}

export const DonationDetails: React.FC<DonationDetailsProps> = ({
  donation,
  onBack,
  onTrackRescue
}) => {
  const { acceptDonation } = useApp();
  const timeLeft = formatTimeLeft(donation.pickupDeadline);
  const statusInfo = getStatusBadge(donation.status);

  // FEATURE 1: FOOD URGENCY ENGINE (Deterministic)
  const urgencyAnalysis: UrgencyAnalysisResult = calculateFoodUrgency(donation);

  // FEATURE 2: NGO MATCHING ENGINE (Deterministic & Explainable)
  const rankedNGOs: NGOMatchResult[] = rankNGOsForDonation(donation);
  const topMatch = rankedNGOs[0];

  const [selectedMatchNgo, setSelectedMatchNgo] = useState<NGOMatchResult>(topMatch);
  const [isReanalyzing, setIsReanalyzing] = useState<boolean>(false);

  const handleReanalyze = () => {
    setIsReanalyzing(true);
    setTimeout(() => {
      setIsReanalyzing(false);
    }, 400);
  };

  const handleAccept = () => {
    acceptDonation(donation.id);
    if (onTrackRescue) {
      onTrackRescue({ ...donation, status: 'accepted' });
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12 animate-in fade-in duration-300">
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-forest-800 bg-white rounded-xl border border-warm-200/80 hover:bg-forest-50 hover:border-forest-300 transition-all shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Listings
        </button>

        <div className="flex items-center gap-3">
          <span className={`px-3 py-1 text-xs font-semibold rounded-full border ${statusInfo.color}`}>
            {statusInfo.label}
          </span>
          <span className={`px-3 py-1 text-xs font-semibold rounded-full border ${getUrgencyBadgeColor(urgencyAnalysis.urgencyLevel)} flex items-center gap-1.5`}>
            {urgencyAnalysis.urgencyLevel === 'critical' && <span className="w-2 h-2 rounded-full bg-amber-500 badge-pulse" />}
            Urgency: {urgencyAnalysis.urgencyLevel.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Main Hero Header */}
      <div className="bg-white rounded-3xl border border-warm-200/80 p-6 sm:p-8 shadow-soft">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Image */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl overflow-hidden border border-warm-200 aspect-[4/3] bg-warm-100 shadow-inner relative group">
              <img
                src={donation.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80'}
                alt={donation.foodName}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute top-3 left-3 bg-forest-950/80 backdrop-blur-md text-white text-xs font-medium px-3 py-1 rounded-full">
                {donation.category}
              </div>
            </div>
          </div>

          {/* Core Info */}
          <div className="lg:col-span-7 flex flex-col justify-between h-full">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-warm-500 mb-2">
                <span>RESCUE ID: {donation.id}</span>
                <span>•</span>
                <span>Created {new Date(donation.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-display font-bold text-forest-950 tracking-tight leading-tight mb-3">
                {donation.foodName}
              </h1>

              <p className="text-warm-800 text-sm leading-relaxed mb-6">
                {donation.description}
              </p>

              {/* Donor info snippet */}
              <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-warm-50 border border-warm-200/70 mb-6">
                <img
                  src={donation.donorAvatar}
                  alt={donation.donorName}
                  className="w-12 h-12 rounded-xl object-cover border border-warm-200"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-forest-900 text-sm">{donation.donorName}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded-md bg-forest-100 text-forest-800 font-medium">
                      {donation.donorType}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-warm-600 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-forest-700" />
                    <span>{donation.location.address}, {donation.location.area}</span>
                  </div>
                </div>
              </div>

              {/* Stats matrix */}
              <div className="grid grid-cols-3 gap-3 mb-6">
                <div className="p-3 rounded-xl bg-forest-50/60 border border-forest-100">
                  <div className="text-xs text-forest-700 font-medium">Available Quantity</div>
                  <div className="text-lg font-bold text-forest-950 font-display mt-0.5">
                    {donation.quantity} <span className="text-xs font-normal text-forest-700">{donation.unit}</span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-forest-50/60 border border-forest-100">
                  <div className="text-xs text-forest-700 font-medium">Potential Meals</div>
                  <div className="text-lg font-bold text-emerald-700 font-display mt-0.5">
                    ~{donation.estimatedMeals} <span className="text-xs font-normal text-forest-700">meals</span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-warm-50 border border-warm-200/80">
                  <div className="text-xs text-warm-600 font-medium">Pickup Window</div>
                  <div className="text-base font-bold text-forest-950 font-display mt-0.5 flex items-center gap-1">
                    <Clock className="w-4 h-4 text-amber-600" />
                    <span className={timeLeft.minutes < 90 ? 'text-amber-700 font-bold' : ''}>
                      {timeLeft.text}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Action Bar */}
            <div className="pt-4 border-t border-warm-200/80 flex flex-wrap items-center gap-3">
              {donation.status === 'available' ? (
                <button
                  onClick={handleAccept}
                  className="flex-1 min-w-[200px] py-3 px-6 bg-forest-800 hover:bg-forest-900 text-white rounded-xl font-semibold text-sm shadow-premium flex items-center justify-center gap-2 transition-transform active:scale-[0.99]"
                >
                  <HeartHandshake className="w-4 h-4" />
                  Accept Donation as NGO
                </button>
              ) : (
                <button
                  onClick={() => onTrackRescue && onTrackRescue(donation)}
                  className="flex-1 min-w-[200px] py-3 px-6 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold text-sm shadow-premium flex items-center justify-center gap-2 transition-transform active:scale-[0.99]"
                >
                  <Truck className="w-4 h-4" />
                  Track Rescue Progress ({donation.status.replace('_', ' ').toUpperCase()})
                </button>
              )}

              <button
                onClick={handleReanalyze}
                disabled={isReanalyzing}
                className="py-3 px-4 rounded-xl border border-warm-300 hover:bg-warm-100 text-forest-900 text-sm font-semibold flex items-center gap-2 transition-colors disabled:opacity-50"
              >
                <RotateCcw className={`w-4 h-4 text-forest-700 ${isReanalyzing ? 'animate-spin' : ''}`} />
                {isReanalyzing ? 'Re-evaluating...' : 'Analyze Donation'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* FEATURE 4: AI EXPERIENCE (Urgency Analysis + NGO Ranking Engine) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Food Urgency Engine & Safety Checks */}
        <div className="lg:col-span-6 space-y-6">
          {/* Urgency Analysis Card */}
          <div className="bg-white rounded-3xl border border-warm-200/80 p-6 shadow-soft space-y-4">
            <div className="flex items-center justify-between border-b border-warm-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-forest-100 text-forest-800 flex items-center justify-center font-bold">
                  <Sparkles className="w-4 h-4 text-forest-700" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-forest-950 text-base">Food Urgency Engine</h3>
                  <p className="text-[11px] text-warm-500">Deterministic Perishability & Time-Decay Model</p>
                </div>
              </div>

              <div className="text-right">
                <span className="text-xs text-warm-500 block">AI Priority Score</span>
                <span className="text-2xl font-display font-bold text-forest-950">
                  {urgencyAnalysis.priorityScore}<span className="text-xs font-normal text-warm-500">/100</span>
                </span>
              </div>
            </div>

            {/* Score Progress Bar */}
            <div>
              <div className="flex justify-between text-xs text-warm-600 mb-1 font-medium">
                <span>Calculated Priority Urgency</span>
                <span className="font-bold text-forest-900">{urgencyAnalysis.urgencyLevel.toUpperCase()}</span>
              </div>
              <div className="w-full bg-warm-100 rounded-full h-2.5 overflow-hidden">
                <div 
                  className={`h-full rounded-full transition-all duration-700 ${
                    urgencyAnalysis.priorityScore >= 80 
                      ? 'bg-amber-500' 
                      : urgencyAnalysis.priorityScore >= 60 
                      ? 'bg-forest-700' 
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${urgencyAnalysis.priorityScore}%` }}
                />
              </div>
            </div>

            {/* Explanation & Action Box */}
            <div className="p-3.5 rounded-2xl bg-warm-50 border border-warm-200/80 text-xs space-y-2">
              <div>
                <span className="font-bold text-forest-950 block mb-0.5">Engine Explanation:</span>
                <p className="text-warm-700 leading-relaxed">{urgencyAnalysis.explanation}</p>
              </div>
              <div className="pt-2 border-t border-warm-200/60">
                <span className="font-bold text-forest-950 block mb-0.5">Recommended Timeframe:</span>
                <span className="font-semibold text-forest-800 bg-white px-2 py-0.5 rounded border border-warm-200">
                  {urgencyAnalysis.recommendedTimeframe}
                </span>
              </div>
              <div>
                <span className="font-bold text-forest-950 block mb-0.5">Suggested Next Action:</span>
                <p className="text-forest-900 font-medium">{urgencyAnalysis.suggestedAction}</p>
              </div>
            </div>

            {/* Warnings when insufficient safety information is provided */}
            {urgencyAnalysis.safetyWarnings.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-amber-950">
                  <AlertTriangle className="w-4 h-4 text-amber-700" />
                  Food Safety Compliance Warnings ({urgencyAnalysis.safetyWarnings.length})
                </div>
                {urgencyAnalysis.safetyWarnings.map((warn, i) => (
                  <p key={i} className="text-[11px] leading-relaxed text-amber-900 pl-5">
                    • {warn}
                  </p>
                ))}
              </div>
            )}

            {/* Food handling considerations */}
            <div className="space-y-1.5 text-xs">
              <span className="font-bold text-forest-950 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Food Handling Considerations:
              </span>
              <ul className="space-y-1 pl-4 text-warm-700">
                {urgencyAnalysis.handlingConsiderations.map((item, idx) => (
                  <li key={idx} className="list-disc text-[11px] leading-relaxed">
                    {item}
                  </li>
                ))}
                <li className="list-disc text-[11px] text-warm-500 italic">
                  Note: Never claim food is safe based solely on AI — physical temperature verification required.
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Right Column: NGO Matching Engine (Transparent scoring) */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-3xl border border-warm-200/80 p-6 shadow-soft space-y-4">
            <div className="flex items-center justify-between border-b border-warm-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center font-bold">
                  <HeartHandshake className="w-4 h-4 text-emerald-700" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-forest-950 text-base">NGO Matching Engine</h3>
                  <p className="text-[11px] text-warm-500">Deterministic Multi-Factor Compatibility Ranking</p>
                </div>
              </div>
              <span className="text-[10px] font-mono bg-warm-100 px-2 py-0.5 rounded border border-warm-200 text-warm-700">
                Transparent Logic
              </span>
            </div>

            {/* Top Match Highlight */}
            <div className="p-4 rounded-2xl bg-forest-900 text-white space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                    Top Ranked Recommendation
                  </span>
                  <h4 className="font-display font-bold text-lg text-white">
                    {selectedMatchNgo.ngo.name}
                  </h4>
                </div>
                <div className="text-right">
                  <span className="text-3xl font-display font-extrabold text-emerald-400">
                    {selectedMatchNgo.matchScore}
                  </span>
                  <span className="text-xs text-forest-300">/100</span>
                </div>
              </div>

              {/* Explainable match sentence */}
              <p className="text-xs text-forest-100 leading-relaxed bg-white/10 p-3 rounded-xl border border-white/10">
                "{selectedMatchNgo.explanation}"
              </p>

              {/* Score Breakdown Pills */}
              <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                <div className="bg-white/5 rounded-lg p-1.5 border border-white/10">
                  <span className="text-forest-300 block text-[9px]">Proximity</span>
                  <strong className="text-white">{selectedMatchNgo.scoreBreakdown.proximityScore}/30</strong>
                </div>
                <div className="bg-white/5 rounded-lg p-1.5 border border-white/10">
                  <span className="text-forest-300 block text-[9px]">Category</span>
                  <strong className="text-white">{selectedMatchNgo.scoreBreakdown.categoryScore}/30</strong>
                </div>
                <div className="bg-white/5 rounded-lg p-1.5 border border-white/10">
                  <span className="text-forest-300 block text-[9px]">Capacity</span>
                  <strong className="text-white">{selectedMatchNgo.scoreBreakdown.capacityScore}/20</strong>
                </div>
                <div className="bg-white/5 rounded-lg p-1.5 border border-white/10">
                  <span className="text-forest-300 block text-[9px]">Fleet</span>
                  <strong className="text-white">{selectedMatchNgo.scoreBreakdown.fleetScore}/20</strong>
                </div>
              </div>
            </div>

            {/* List of other ranked NGOs */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-warm-600 block">
                All Ranked Relief Agencies ({rankedNGOs.length}):
              </span>
              {rankedNGOs.map((match) => (
                <div
                  key={match.ngo.id}
                  onClick={() => setSelectedMatchNgo(match)}
                  className={`p-3 rounded-2xl border text-xs cursor-pointer transition-all flex items-center justify-between ${
                    selectedMatchNgo.ngo.id === match.ngo.id
                      ? 'bg-forest-50 border-forest-300 ring-1 ring-forest-400/20'
                      : 'bg-warm-50/60 border-warm-200/80 hover:bg-warm-100'
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-semibold text-forest-950 truncate">{match.ngo.name}</div>
                    <div className="text-[11px] text-warm-500">
                      {match.ngo.distanceMiles} mi • {match.ngo.capacity} • {match.ngo.activeDrivers} vans
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-display font-bold text-sm text-forest-900">
                      {match.matchScore}%
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-warm-400" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
