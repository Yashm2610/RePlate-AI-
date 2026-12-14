import React, { useState } from 'react';
import { 
  Truck, 
  MapPin, 
  CheckCircle2, 
  Building2, 
  ShieldCheck, 
  ArrowLeft, 
  Sparkles,
  Calendar,
  Package,
  Check,
  ChevronRight,
  AlertTriangle
} from 'lucide-react';
import { FoodDonation, RescueStatus } from '../types';
import { useApp } from '../context/AppContext';

interface RescueTrackingProps {
  donation: FoodDonation;
  onBack: () => void;
}

// 5 Required workflow statuses:
// Available -> Accepted -> Pickup Scheduled -> Collected -> Completed
const WORKFLOW_STEPS: { status: RescueStatus; title: string; desc: string; icon: any }[] = [
  {
    status: 'available',
    title: 'Available',
    desc: 'Donation published on the RePlate AI network and awaiting NGO match.',
    icon: Package
  },
  {
    status: 'accepted',
    title: 'Accepted',
    desc: 'NGO claimed rescue responsibility and verified payload compatibility.',
    icon: CheckCircle2
  },
  {
    status: 'pickup_scheduled',
    title: 'Pickup Scheduled',
    desc: 'Driver and refrigerated transport assigned with estimated pickup ETA.',
    icon: Calendar
  },
  {
    status: 'collected',
    title: 'Collected',
    desc: 'Food inspected, temperature verified, and loaded onto vehicle.',
    icon: Truck
  },
  {
    status: 'completed',
    title: 'Completed',
    desc: 'Delivered to distribution hub and served to community beneficiaries.',
    icon: Sparkles
  }
];

export const RescueTracking: React.FC<RescueTrackingProps> = ({
  donation: propDonation,
  onBack
}) => {
  const { donations, updateDonationStatus } = useApp();
  const [isUpdating, setIsUpdating] = useState(false);

  // Always bind to the live version in context so updates persist and re-render
  const donation = donations.find(d => d.id === propDonation.id) || propDonation;

  const currentStepIndex = WORKFLOW_STEPS.findIndex(s => s.status === donation.status);

  const handleAdvanceStep = async () => {
    if (isUpdating) return;
    if (currentStepIndex < WORKFLOW_STEPS.length - 1) {
      const nextStatus = WORKFLOW_STEPS[currentStepIndex + 1].status;
      setIsUpdating(true);
      try {
        await updateDonationStatus(donation.id, nextStatus);
      } finally {
        setIsUpdating(false);
      }
    }
  };

  const handleStepClick = async (status: RescueStatus) => {
    if (isUpdating || currentStepIndex === -1) return;
    setIsUpdating(true);
    try {
      await updateDonationStatus(donation.id, status);
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12 animate-in fade-in duration-300">
      {/* Header Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-forest-800 bg-white rounded-xl border border-warm-200/80 hover:bg-forest-50 transition-all shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 badge-pulse" />
          <span className="text-xs font-semibold text-forest-900 font-mono">
            LIVE RESCUE TELEMETRY
          </span>
        </div>
      </div>

      {/* Main Status Overview Card */}
      <div className="bg-white rounded-3xl border border-warm-200/80 p-6 sm:p-8 shadow-soft">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-warm-200/80">
          <div>
            <span className="text-xs font-mono font-medium text-warm-500 uppercase">
              Mission ID: RSC-2026-{donation.id.replace('DON-', '')}
            </span>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-forest-950 mt-1">
              {donation.foodName}
            </h1>
            <p className="text-sm text-warm-700 mt-1 flex items-center gap-2">
              <span>{donation.quantity} {donation.unit}</span>
              <span>•</span>
              <span className="text-emerald-700 font-semibold">~{donation.estimatedMeals} Meals Rescued</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {currentStepIndex === -1 ? (
              <div className="px-4 py-2.5 rounded-xl bg-amber-50 text-amber-900 border border-amber-200 text-xs font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                {donation.status === 'expired' ? 'Expired: pickup deadline passed' : 'Donation cancelled'}
              </div>
            ) : currentStepIndex < WORKFLOW_STEPS.length - 1 ? (
              <button
                onClick={handleAdvanceStep}
                className="px-5 py-3 bg-forest-800 hover:bg-forest-900 text-white rounded-xl text-xs font-bold shadow-premium flex items-center gap-2 transition-transform active:scale-95"
              >
                <span>Advance to: <strong>{WORKFLOW_STEPS[currentStepIndex + 1].title}</strong></span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <div className="px-4 py-2.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center gap-1.5">
                <Check className="w-4 h-4" />
                Rescue Fully Completed
              </div>
            )}
            
            <span className="px-3.5 py-2 rounded-xl bg-forest-50 text-forest-800 border border-forest-200 text-xs font-bold uppercase tracking-wider">
              {donation.status.replace('_', ' ')}
            </span>
          </div>
        </div>

        {/* Live Interactive Workflow Timeline */}
        <div className="pt-8">
          <div className="relative">
            <div className="space-y-6">
              {WORKFLOW_STEPS.map((step, idx) => {
                const isPassed = idx <= currentStepIndex;
                const isCurrent = idx === currentStepIndex;
                const IconComponent = step.icon;

                return (
                  <div key={step.status} className="relative flex items-start gap-5">
                    {/* Circle icon marker */}
                    <div 
                      onClick={() => handleStepClick(step.status)}
                      title={`Jump to ${step.title}`}
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border transition-all z-10 cursor-pointer ${
                        isCurrent 
                          ? 'bg-forest-800 text-white border-forest-800 ring-4 ring-forest-100 shadow-md scale-105'
                          : isPassed 
                          ? 'bg-emerald-500 text-white border-emerald-500 shadow-sm' 
                          : 'bg-warm-100 text-warm-400 border-warm-200 hover:border-forest-400'
                      }`}
                    >
                      <IconComponent className="w-5 h-5" />
                    </div>

                    {/* Step details */}
                    <div className={`flex-1 p-4 rounded-2xl border transition-colors ${
                      isCurrent 
                        ? 'bg-forest-50/80 border-forest-200' 
                        : isPassed 
                        ? 'bg-warm-50/60 border-warm-200/70' 
                        : 'bg-warm-50/30 border-warm-200/40 opacity-70'
                    }`}>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono text-warm-400">Step {idx + 1}</span>
                          <h3 className={`font-display font-semibold text-base ${
                            isCurrent ? 'text-forest-950 font-bold' : isPassed ? 'text-forest-900' : 'text-warm-500'
                          }`}>
                            {step.title}
                          </h3>
                        </div>

                        {isPassed && (
                          <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 w-fit">
                            {isCurrent ? 'Active Now' : 'Completed'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-warm-700 leading-relaxed">
                        {step.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Transit Driver & NGO Details Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* NGO Contact Info */}
        <div className="bg-white rounded-3xl border border-warm-200/80 p-6 shadow-soft">
          <h3 className="text-base font-display font-semibold text-forest-950 flex items-center gap-2 mb-4">
            <Building2 className="w-4 h-4 text-forest-700" />
            Assigned NGO Beneficiary
          </h3>

          <div className="flex items-center gap-3.5 mb-4">
            <img
              src={donation.claimedByNGO?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&h=120&q=80'}
              alt="NGO"
              className="w-12 h-12 rounded-xl object-cover border border-warm-200"
            />
            <div>
              <h4 className="font-semibold text-forest-900 text-sm">
                {donation.claimedByNGO?.name || 'City Bread & Shelter Relief'}
              </h4>
              <p className="text-xs text-warm-600">
                Contact: {donation.claimedByNGO?.contactPerson || 'David Chen, Logistics Lead'}
              </p>
            </div>
          </div>

          <div className="space-y-2 text-xs bg-warm-50 p-3.5 rounded-2xl border border-warm-200/80">
            <div className="flex justify-between">
              <span className="text-warm-500">Dispatch Phone:</span>
              <span className="font-semibold text-forest-900">{donation.claimedByNGO?.phone || '+1 (555) 349-8812'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-warm-500">Fleet Unit:</span>
              <span className="font-semibold text-forest-900">{donation.claimedByNGO?.fleetAssigned || 'Transit Electric Van #04'}</span>
            </div>
          </div>
        </div>

        {/* Donor Pickup Dock Details */}
        <div className="bg-white rounded-3xl border border-warm-200/80 p-6 shadow-soft">
          <h3 className="text-base font-display font-semibold text-forest-950 flex items-center gap-2 mb-4">
            <MapPin className="w-4 h-4 text-forest-700" />
            Pickup Location & Access Dock
          </h3>

          <div className="space-y-3 text-xs">
            <div className="bg-warm-50 p-3.5 rounded-2xl border border-warm-200/80 space-y-1">
              <div className="font-semibold text-forest-950 text-sm">{donation.donorName}</div>
              <div className="text-warm-700">{donation.location.address}</div>
              <div className="text-warm-600">{donation.location.area}, {donation.location.city}</div>
            </div>

            <div className="p-3 bg-forest-50/70 rounded-xl border border-forest-100 flex items-center gap-2 text-forest-900">
              <ShieldCheck className="w-4 h-4 text-forest-700 shrink-0" />
              <span>Security Access Protocol: Commercial Service Dock B (Ring buzzer 04)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
