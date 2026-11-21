import React from 'react';
import { 
  ArrowRight, 
  Sparkles, 
  Building2, 
  ShieldCheck, 
  Clock, 
  Leaf, 
  CheckCircle2, 
  ChevronRight,
  UtensilsCrossed
} from 'lucide-react';
import { DonationCard } from '../components/DonationCard';
import { FoodDonation } from '../types';
import { useApp } from '../context/AppContext';

interface LandingPageProps {
  onNavigate: (route: string) => void;
  onOpenCreateDonation: () => void;
  onSelectDonation: (donation: FoodDonation) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onNavigate,
  onOpenCreateDonation,
  onSelectDonation
}) => {
  const { donations, acceptDonation } = useApp();

  const completedMeals = donations
    .filter(d => ['accepted', 'pickup_scheduled', 'collected', 'completed'].includes(d.status))
    .reduce((sum, d) => sum + (d.estimatedMeals || 0), 0) + 148200;

  const totalKg = Math.round(
    donations.reduce((sum, d) => sum + (d.quantity * (d.unit.includes('kg') ? 1 : 1.2)), 0) + 63700
  );

  const totalCarbon = Math.round(
    donations.reduce((sum, d) => sum + (d.aiAnalysis?.carbonSavedKg || 0), 0) + 191200
  );

  const availablePreview = donations.filter(d => d.status === 'available').slice(0, 2);

  return (
    <div className="space-y-24 pb-20 animate-in fade-in duration-300">
      {/* 1. HERO SECTION */}
      <section className="relative overflow-hidden pt-8 pb-12 sm:pt-14 sm:pb-20">
        <div className="max-w-5xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-forest-100/90 text-forest-800 text-xs sm:text-sm font-semibold border border-forest-200 shadow-sm">
            <span className="w-2 h-2 rounded-full bg-emerald-500 badge-pulse" />
            <span>Intelligent Autonomous Food Rescue Network</span>
          </div>

          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-display font-extrabold text-forest-950 tracking-tight leading-[1.08]">
            Good food deserves a <br className="hidden sm:inline" />
            <span className="bg-gradient-to-r from-forest-800 via-emerald-700 to-forest-900 bg-clip-text text-transparent">
              second destination.
            </span>
          </h1>

          <p className="max-w-2xl mx-auto text-base sm:text-lg text-warm-800 font-normal leading-relaxed">
            RePlate AI connects commercial kitchens, luxury hotels, and supermarket surpluses with vetted community food shelters in under 15 minutes. Powered by automated freshness prediction and algorithmic dispatch.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              onClick={() => onNavigate('ngo-dashboard')}
              className="w-full sm:w-auto px-7 py-4 rounded-2xl bg-forest-900 hover:bg-forest-950 text-white font-bold text-sm shadow-premium flex items-center justify-center gap-2.5 transition-transform duration-200 active:scale-95 group"
            >
              <span>Explore Rescue Radar</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>

            <button
              onClick={onOpenCreateDonation}
              className="w-full sm:w-auto px-7 py-4 rounded-2xl bg-white hover:bg-forest-50 text-forest-900 font-bold text-sm border border-warm-300 shadow-soft flex items-center justify-center gap-2 transition-colors"
            >
              <UtensilsCrossed className="w-4 h-4 text-forest-700" />
              <span>Donate Commercial Surplus</span>
            </button>
          </div>

          {/* Social Proof Badges */}
          <div className="pt-8 flex flex-wrap items-center justify-center gap-6 sm:gap-10 text-xs font-medium text-warm-700">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Good Samaritan Act Safe</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-forest-700" />
              <span>Average 14-Min Dispatch</span>
            </div>
            <div className="flex items-center gap-2">
              <Leaf className="w-4 h-4 text-emerald-600" />
              <span>100% Zero-Landfill Certified</span>
            </div>
          </div>
        </div>

        {/* Hero Live Card Preview */}
        <div className="mt-12 max-w-4xl mx-auto bg-white rounded-3xl border border-warm-200/80 p-5 sm:p-7 shadow-elevated">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-warm-100 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 badge-pulse" />
              <span className="font-bold text-forest-950">Live Dispatch Telemetry</span>
            </div>
            <span className="text-warm-600">Simulated Real-Time Dispatch</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {availablePreview.map((donation) => (
              <DonationCard
                key={donation.id}
                donation={donation}
                onSelect={onSelectDonation}
                onClaim={() => {
                  acceptDonation(donation.id);
                  onNavigate('ngo-dashboard');
                }}
                actionType="claim"
              />
            ))}
          </div>
        </div>
      </section>

      {/* 2. FOOD RESCUE STATISTICS */}
      <section className="bg-forest-950 text-white rounded-3xl p-8 sm:p-12 shadow-premium relative overflow-hidden">
        <div className="relative z-10 max-w-5xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Measurable Environmental & Social Dividends
            </span>
            <h2 className="text-2xl sm:text-4xl font-display font-bold mt-2">
              Verified Platform Numbers
            </h2>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 text-center">
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
              <div className="text-3xl sm:text-5xl font-display font-extrabold text-emerald-400">
                {completedMeals.toLocaleString()}+
              </div>
              <div className="text-xs sm:text-sm text-forest-200 mt-2 font-medium">Meals Rescued</div>
            </div>

            <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
              <div className="text-3xl sm:text-5xl font-display font-extrabold text-white">
                {(totalKg / 1000).toFixed(1)}k
              </div>
              <div className="text-xs sm:text-sm text-forest-200 mt-2 font-medium">Kilograms Diverted</div>
            </div>

            <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
              <div className="text-3xl sm:text-5xl font-display font-extrabold text-emerald-400">
                {(totalCarbon / 1000).toFixed(1)}t
              </div>
              <div className="text-xs sm:text-sm text-forest-200 mt-2 font-medium">CO₂e Emissions Prevented</div>
            </div>

            <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
              <div className="text-3xl sm:text-5xl font-display font-extrabold text-white">
                98.4%
              </div>
              <div className="text-xs sm:text-sm text-forest-200 mt-2 font-medium">Match Fulfillment Rate</div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. HOW IT WORKS */}
      <section className="max-w-6xl mx-auto space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="text-xs font-semibold text-forest-700 uppercase tracking-wider bg-forest-100 px-3 py-1 rounded-full">
            Autonomous Pipeline
          </span>
          <h2 className="text-3xl sm:text-4xl font-display font-bold text-forest-950">
            How RePlate AI Orchestrates Rescues
          </h2>
          <p className="text-warm-700 text-sm">
            From commercial kitchen wrap-up to soup kitchen dining table in four seamless phases.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {[
            {
              step: '01',
              title: 'Donation Listed',
              desc: 'Donor uploads surplus food details, temperature, and quantity via one-click mobile or web portal.',
              badge: 'Under 60 sec'
            },
            {
              step: '02',
              title: 'AI Freshness Engine',
              desc: 'Proprietary computer vision and shelf-life algorithms evaluate safe consumption windows and assign urgency score.',
              badge: 'Instant Analysis'
            },
            {
              step: '03',
              title: 'Hyper-Local Match',
              desc: 'Algorithms pair payload with nearby vetted shelters based on refrigerated capacity and dietary requirements.',
              badge: 'Within 5 Miles'
            },
            {
              step: '04',
              title: 'Verified Hand-off',
              desc: 'Volunteers and logistics fleets collect the insulated crates with live chain-of-custody tracking.',
              badge: 'Zero Food Waste'
            }
          ].map((item) => (
            <div key={item.step} className="bg-white rounded-3xl p-6 border border-warm-200/80 shadow-soft hover:shadow-premium transition-all flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-2xl font-display font-extrabold text-forest-800">{item.step}</span>
                  <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    {item.badge}
                  </span>
                </div>
                <h3 className="font-display font-bold text-forest-950 text-base mb-2">{item.title}</h3>
                <p className="text-warm-700 text-xs leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. DONOR & NGO SECTIONS */}
      <section className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* For Donors */}
        <div className="bg-white rounded-3xl border border-warm-200/80 p-8 shadow-soft flex flex-col justify-between space-y-6">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-forest-50 text-forest-800 flex items-center justify-center mb-5">
              <Building2 className="w-6 h-6" />
            </div>
            <span className="text-xs font-semibold text-forest-700 uppercase tracking-wider">For Food Businesses</span>
            <h3 className="text-2xl font-display font-bold text-forest-950 mt-1 mb-3">
              Zero-Friction Waste Reduction for Hotels & Caterers
            </h3>
            <p className="text-warm-700 text-sm leading-relaxed mb-6">
              Turn unavoidable commercial surplus into tax-deductible community relief. Avoid municipal compost surcharges and automate ESG sustainability reporting.
            </p>

            <ul className="space-y-3 text-xs text-forest-900 font-medium">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Automated tax deduction receipts & weight verification logs
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Full legal protection under the Federal Bill Emerson Good Samaritan Act
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Flexible scheduled or on-demand kitchen loading bay collection
              </li>
            </ul>
          </div>

          <button
            onClick={() => onNavigate('donor-dashboard')}
            className="w-full py-3.5 bg-forest-900 hover:bg-forest-950 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-2"
          >
            Open Donor Portal
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* For NGOs */}
        <div className="bg-white rounded-3xl border border-warm-200/80 p-8 shadow-soft flex flex-col justify-between space-y-6">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-800 flex items-center justify-center mb-5">
              <Sparkles className="w-6 h-6" />
            </div>
            <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">For Food Pantries & Shelters</span>
            <h3 className="text-2xl font-display font-bold text-forest-950 mt-1 mb-3">
              High-Quality Caloric Influx Without Administrative Overhead
            </h3>
            <p className="text-warm-700 text-sm leading-relaxed mb-6">
              Receive notifications for pre-inspected hot dishes, fresh bakery goods, and organic produce right in your radius, matched to your daily client headcount.
            </p>

            <ul className="space-y-3 text-xs text-forest-900 font-medium">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Live urgency indicators for same-day warm food intake
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Cold-chain verification and allergen safety transparency
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Integrated driver routing with dispatch ETA updates
              </li>
            </ul>
          </div>

          <button
            onClick={() => onNavigate('ngo-dashboard')}
            className="w-full py-3.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-2"
          >
            Access NGO Food Radar
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* 5. IMPACT CALL TO ACTION */}
      <section className="bg-gradient-to-br from-forest-900 to-forest-950 text-white rounded-3xl p-8 sm:p-14 text-center max-w-5xl mx-auto shadow-premium">
        <h2 className="text-3xl sm:text-4xl font-display font-bold mb-4">
          Ready to eliminate edible food waste in your city?
        </h2>
        <p className="text-forest-200 text-sm sm:text-base max-w-xl mx-auto mb-8 leading-relaxed">
          Join over 140 leading food businesses and 68 humanitarian shelters actively rescuing surplus every single day.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <button
            onClick={onOpenCreateDonation}
            className="w-full sm:w-auto px-8 py-3.5 bg-emerald-500 hover:bg-emerald-400 text-forest-950 font-bold text-sm rounded-xl shadow-lg transition-transform active:scale-95"
          >
            Create Surplus Donation
          </button>
          <button
            onClick={() => onNavigate('impact-dashboard')}
            className="w-full sm:w-auto px-8 py-3.5 bg-white/10 hover:bg-white/20 text-white font-bold text-sm rounded-xl border border-white/20 transition-colors"
          >
            Explore Public Impact Map
          </button>
        </div>
      </section>
    </div>
  );
};
