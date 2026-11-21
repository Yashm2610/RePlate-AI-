import React from 'react';
import { 
  Building2, 
  HeartHandshake, 
  MapPin, 
  Clock, 
  Sparkles, 
  ArrowRight, 
  CheckCircle2, 
  ShieldCheck,
  Truck,
  Leaf,
  ChevronRight
} from 'lucide-react';
import { FoodDonation } from '../types';
import { formatTimeLeft, getUrgencyBadgeColor } from '../utils';

interface DonationCardProps {
  donation: FoodDonation;
  onSelect: (donation: FoodDonation) => void;
  onClaim?: (donation: FoodDonation) => void;
  actionType?: 'view' | 'claim' | 'track';
}

export const DonationCard: React.FC<DonationCardProps> = ({
  donation,
  onSelect,
  onClaim,
  actionType = 'view'
}) => {
  const timeLeft = formatTimeLeft(donation.pickupDeadline);

  return (
    <div 
      onClick={() => onSelect(donation)}
      className="group relative bg-white rounded-2xl border border-warm-200/80 p-5 shadow-soft hover:shadow-premium hover:border-forest-300 transition-all duration-300 flex flex-col justify-between cursor-pointer overflow-hidden"
    >
      {/* Top Banner & Urgency */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-forest-50 text-forest-800 border border-forest-200/70">
              {donation.category}
            </span>
            <span className={`text-xs font-medium px-2.5 py-0.5 rounded-full border ${getUrgencyBadgeColor(donation.urgency)} flex items-center gap-1`}>
              {donation.urgency === 'critical' && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 badge-pulse" />}
              {donation.urgency === 'critical' ? 'Urgent Pickup' : donation.urgency.toUpperCase()}
            </span>
          </div>

          <div className="flex items-center gap-1 text-xs font-medium text-warm-700 bg-warm-50 px-2 py-1 rounded-md border border-warm-200">
            <Clock className="w-3.5 h-3.5 text-forest-600" />
            <span className={timeLeft.minutes < 90 ? 'text-amber-700 font-semibold' : ''}>
              {timeLeft.text}
            </span>
          </div>
        </div>

        {/* Thumbnail & Title */}
        <div className="flex gap-4 items-start mb-3">
          {donation.imageUrl && (
            <div className="w-16 h-16 rounded-xl overflow-hidden flex-shrink-0 border border-warm-200/80 bg-warm-100">
              <img 
                src={donation.imageUrl} 
                alt={donation.foodName} 
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <h4 className="font-display font-semibold text-forest-950 text-base leading-snug truncate group-hover:text-forest-700 transition-colors">
              {donation.foodName}
            </h4>
            <div className="flex items-center gap-1.5 text-xs text-warm-700 mt-1">
              <Building2 className="w-3.5 h-3.5 text-warm-500" />
              <span className="truncate font-medium">{donation.donorName}</span>
              <span className="text-warm-400">•</span>
              <span className="text-warm-600 font-mono text-[11px]">{donation.id}</span>
            </div>
          </div>
        </div>

        {/* Quantities & Location */}
        <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-warm-50/70 border border-warm-200/60 mb-3 text-xs">
          <div>
            <span className="text-warm-500 block text-[11px]">Quantity Available</span>
            <span className="font-semibold text-forest-900">{donation.quantity} {donation.unit}</span>
          </div>
          <div>
            <span className="text-warm-500 block text-[11px]">Estimated Impact</span>
            <span className="font-semibold text-emerald-700 flex items-center gap-1">
              <Leaf className="w-3 h-3" />
              ~{donation.estimatedMeals} meals
            </span>
          </div>
        </div>

        {/* AI Freshness Tag */}
        {donation.aiAnalysis && (
          <div className="flex items-center justify-between text-xs py-1 px-2 mb-2 rounded-lg bg-forest-50/70 text-forest-800 border border-forest-100">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-forest-600" />
              <span className="text-[11px] font-medium">RePlate AI Index:</span>
              <span className="font-bold text-forest-900">{donation.aiAnalysis.freshnessScore}% Fresh</span>
            </div>
            <span className="text-[11px] text-forest-700 font-medium">
              +{donation.aiAnalysis.carbonSavedKg}kg CO₂e saved
            </span>
          </div>
        )}

        <div className="flex items-center gap-1.5 text-xs text-warm-600 mt-1">
          <MapPin className="w-3.5 h-3.5 text-warm-400 shrink-0" />
          <span className="truncate">{donation.location.area}, {donation.location.city}</span>
          {donation.location.distanceMiles && (
            <span className="text-forest-700 font-medium text-[11px]">({donation.location.distanceMiles} mi away)</span>
          )}
        </div>
      </div>

      {/* Action Footer */}
      <div className="mt-4 pt-3 border-t border-warm-100 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs text-warm-600">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          <span className="capitalize">{donation.temperatureRequirement} safe</span>
        </div>

        {actionType === 'claim' && donation.status === 'available' ? (
          <button 
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onClaim) onClaim(donation);
            }}
            className="px-3.5 py-1.5 bg-forest-800 hover:bg-forest-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-colors"
          >
            Claim Rescue
            <ArrowRight className="w-3 h-3" />
          </button>
        ) : (
          <div className="flex items-center gap-1 text-xs font-semibold text-forest-800 group-hover:translate-x-1 transition-transform">
            <span>View Details</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </div>
        )}
      </div>
    </div>
  );
};

