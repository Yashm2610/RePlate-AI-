import React, { useState } from 'react';
import { 
  Sparkles, 
  X,
  Check,
  Utensils,
  AlertCircle,
  Clock,
  MapPin,
  Calendar
} from 'lucide-react';
import { FoodCategory, FoodDonation, UrgencyLevel } from '../types';
import { useApp } from '../context/AppContext';

interface CreateDonationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreatedSuccess?: (donation: FoodDonation) => void;
}

const CATEGORIES: FoodCategory[] = [
  'Cooked Meals',
  'Bakery & Pastry',
  'Fresh Produce',
  'Dairy & Refrigerated',
  'Packaged & Canned',
  'Beverages'
];

export const CreateDonationModal: React.FC<CreateDonationModalProps> = ({
  isOpen,
  onClose,
  onCreatedSuccess
}) => {
  const { createDonation } = useApp();

  const [foodName, setFoodName] = useState('');
  const [category, setCategory] = useState<FoodCategory>('Cooked Meals');
  const [quantity, setQuantity] = useState<string>('50');
  const [unit, setUnit] = useState('servings / meal boxes');
  const [pickupHours, setPickupHours] = useState('3');
  const [locationAddress, setLocationAddress] = useState('450 West Riverfront Ave, Service Dock B');
  const [area, setArea] = useState('Downtown Arts District');
  const [description, setDescription] = useState('');
  const [storageDetails, setStorageDetails] = useState('');
  const [tempReq, setTempReq] = useState<'ambient' | 'chilled' | 'frozen' | 'hot-holding'>('ambient');
  const [urgency, setUrgency] = useState<UrgencyLevel>('high');
  const [dietaryTags, setDietaryTags] = useState<string[]>(['Nut-Free', 'Halal']);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  if (!isOpen) return null;

  const handleAiAutoFill = () => {
    setFoodName('Catered Gourmet Panini & Herb Quinoa Bowls');
    setCategory('Cooked Meals');
    setQuantity('65');
    setUnit('individual sealed boxes');
    setDescription('Unopened corporate banquet lunch boxes prepared 1.5 hours ago. Includes roasted Mediterranean vegetables, lemon chicken, and herb dressing.');
    setStorageDetails('Held safely in thermal insulated containers at 62°C. Must be collected promptly.');
    setTempReq('hot-holding');
    setUrgency('critical');
    setDietaryTags(['Halal', 'Nut-Free', 'High-Protein']);
    setFormErrors({});
  };

  const validate = () => {
    const errors: Record<string, string> = {};
    if (!foodName.trim()) {
      errors.foodName = 'Food name or title is required.';
    }
    const numQty = Number(quantity);
    if (!quantity || isNaN(numQty) || numQty <= 0) {
      errors.quantity = 'Quantity must be a positive number greater than 0.';
    }
    if (!unit.trim()) {
      errors.unit = 'Unit of measure is required.';
    }
    const hours = parseFloat(pickupHours);
    if (isNaN(hours) || hours <= 0) {
      errors.pickupHours = 'Pickup deadline must be at least 1 hour.';
    }
    if (!locationAddress.trim()) {
      errors.locationAddress = 'Pickup address is required.';
    }
    if (!area.trim()) {
      errors.area = 'District / Area is required.';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!validate()) {
      return;
    }

    setIsSubmitting(true);

    const deadline = new Date(Date.now() + parseFloat(pickupHours) * 3600 * 1000).toISOString();

    const result = await createDonation({
      foodName,
      category,
      quantity: Number(quantity),
      unit,
      donorName: 'L\'Atelier Boulangerie & Cafe',
      donorType: 'Bakery',
      donorAvatar: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=120&h=120&q=80',
      location: {
        address: locationAddress,
        area: area,
        city: 'Metro City',
        distanceMiles: 1.6
      },
      pickupDeadline: deadline,
      description: description || 'Fresh commercial surplus prepared under certified kitchen hygiene protocols.',
      storageDetails: storageDetails || 'Stored according to municipal food safety standards.',
      temperatureRequirement: tempReq,
      urgency,
      dietaryTags
    });

    setIsSubmitting(false);

    if (result.success && result.donation) {
      onClose();
      if (onCreatedSuccess) {
        onCreatedSuccess(result.donation);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-forest-950/60 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-white rounded-3xl border border-warm-200 shadow-elevated overflow-hidden my-8">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-warm-200/80 bg-warm-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-forest-800 text-white flex items-center justify-center shadow-sm">
              <Utensils className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-forest-950 text-xl">Create Food Rescue Donation</h2>
              <p className="text-xs text-warm-600">List surplus food for immediate dispatch to vetted local NGOs</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAiAutoFill}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1.5 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              AI Autofill Demo
            </button>

            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full flex items-center justify-center text-warm-500 hover:text-forest-900 hover:bg-warm-200 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Food Name */}
          <div>
            <label className="block text-xs font-semibold text-forest-900 mb-1">
              Food Item Name or Title *
            </label>
            <input
              type="text"
              value={foodName}
              onChange={(e) => {
                setFoodName(e.target.value);
                if (formErrors.foodName) setFormErrors({ ...formErrors, foodName: '' });
              }}
              placeholder="e.g., Prepared Gourmet Lunch Trays & Warm Soup"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-forest-900 placeholder:text-warm-400 bg-white focus:outline-none ${
                formErrors.foodName 
                  ? 'border-red-400 focus:border-red-600 focus:ring-1 focus:ring-red-500/20' 
                  : 'border-warm-300 focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20'
              }`}
            />
            {formErrors.foodName && (
              <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {formErrors.foodName}
              </p>
            )}
          </div>

          {/* Category & Urgency */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-forest-900 mb-1">
                Food Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FoodCategory)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-warm-300 focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20 text-sm text-forest-900 bg-white"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-forest-900 mb-1">
                Urgency Level *
              </label>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as UrgencyLevel)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-warm-300 focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20 text-sm text-forest-900 bg-white"
              >
                <option value="critical">Critical (&lt; 2 hrs immediate pickup)</option>
                <option value="high">High (&lt; 4 hrs pickup)</option>
                <option value="medium">Medium (&lt; 8 hrs pickup)</option>
                <option value="low">Low (Flexible today)</option>
              </select>
            </div>
          </div>

          {/* Quantity & Unit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-forest-900 mb-1">
                Estimated Quantity *
              </label>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => {
                  setQuantity(e.target.value);
                  if (formErrors.quantity) setFormErrors({ ...formErrors, quantity: '' });
                }}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-forest-900 bg-white focus:outline-none ${
                  formErrors.quantity 
                    ? 'border-red-400 focus:border-red-600' 
                    : 'border-warm-300 focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20'
                }`}
              />
              {formErrors.quantity && (
                <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {formErrors.quantity}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-forest-900 mb-1">
                Unit of Measure *
              </label>
              <input
                type="text"
                value={unit}
                onChange={(e) => {
                  setUnit(e.target.value);
                  if (formErrors.unit) setFormErrors({ ...formErrors, unit: '' });
                }}
                placeholder="e.g., hotel pans, boxes, kg"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-forest-900 bg-white focus:outline-none ${
                  formErrors.unit 
                    ? 'border-red-400 focus:border-red-600' 
                    : 'border-warm-300 focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20'
                }`}
              />
              {formErrors.unit && (
                <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {formErrors.unit}
                </p>
              )}
            </div>
          </div>

          {/* Deadline & Temp Requirement */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-forest-900 mb-1">
                Pickup Window Deadline *
              </label>
              <select
                value={pickupHours}
                onChange={(e) => setPickupHours(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-warm-300 focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20 text-sm text-forest-900 bg-white"
              >
                <option value="1">Within 1 Hour (Critical Urgent)</option>
                <option value="2">Within 2 Hours (Urgent)</option>
                <option value="4">Within 4 Hours (High Priority)</option>
                <option value="8">Within 8 Hours (Same-day)</option>
                <option value="24">Within 24 Hours (Next Day)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-forest-900 mb-1">
                Temperature Requirement *
              </label>
              <select
                value={tempReq}
                onChange={(e) => setTempReq(e.target.value as any)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-warm-300 focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20 text-sm text-forest-900 bg-white"
              >
                <option value="ambient">Ambient (Room Temperature)</option>
                <option value="chilled">Chilled / Refrigerated (2-5°C)</option>
                <option value="hot-holding">Hot Holding (&gt;63°C)</option>
                <option value="frozen">Frozen (-18°C)</option>
              </select>
            </div>
          </div>

          {/* Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-forest-900 mb-1">
                Pickup Address *
              </label>
              <input
                type="text"
                value={locationAddress}
                onChange={(e) => {
                  setLocationAddress(e.target.value);
                  if (formErrors.locationAddress) setFormErrors({ ...formErrors, locationAddress: '' });
                }}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-forest-900 bg-white focus:outline-none ${
                  formErrors.locationAddress 
                    ? 'border-red-400 focus:border-red-600' 
                    : 'border-warm-300 focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20'
                }`}
              />
              {formErrors.locationAddress && (
                <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {formErrors.locationAddress}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-forest-900 mb-1">
                District / Neighborhood *
              </label>
              <input
                type="text"
                value={area}
                onChange={(e) => {
                  setArea(e.target.value);
                  if (formErrors.area) setFormErrors({ ...formErrors, area: '' });
                }}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-forest-900 bg-white focus:outline-none ${
                  formErrors.area 
                    ? 'border-red-400 focus:border-red-600' 
                    : 'border-warm-300 focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20'
                }`}
              />
              {formErrors.area && (
                <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {formErrors.area}
                </p>
              )}
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-forest-900 mb-1">
              Food Description & Preparation Notes
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe dishes, ingredients, packaging condition, and portion size..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-warm-300 focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20 text-sm text-forest-900 placeholder:text-warm-400 bg-white"
            />
          </div>

          {/* Storage & Safety */}
          <div>
            <label className="block text-xs font-semibold text-forest-900 mb-1">
              Food Safety & Storage Details
            </label>
            <textarea
              rows={2}
              value={storageDetails}
              onChange={(e) => setStorageDetails(e.target.value)}
              placeholder="e.g., Stored in temperature controlled warmer at 65°C; packed in food-grade aluminum pans..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-warm-300 focus:border-forest-600 focus:ring-2 focus:ring-forest-600/20 text-sm text-forest-900 placeholder:text-warm-400 bg-white"
            />
          </div>

          {/* Action buttons */}
          <div className="pt-4 border-t border-warm-200/80 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl border border-warm-300 text-warm-700 hover:bg-warm-100 text-sm font-semibold transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 rounded-xl bg-forest-800 hover:bg-forest-900 text-white text-sm font-semibold shadow-premium flex items-center gap-2 transition-transform active:scale-95 disabled:opacity-60"
            >
              <Check className="w-4 h-4" />
              {isSubmitting ? 'Publishing...' : 'Publish Donation to Network'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
