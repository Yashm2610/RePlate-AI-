// Types mirror the FastAPI response schemas (backend/app/schemas/schemas.py) one-to-one,
// so nothing is invented or defaulted on the client.

export type FoodCategory =
  | 'Cooked Meals'
  | 'Bakery & Pastry'
  | 'Fresh Produce'
  | 'Dairy & Refrigerated'
  | 'Packaged & Canned'
  | 'Beverages';

export const FOOD_CATEGORIES: FoodCategory[] = [
  'Cooked Meals',
  'Bakery & Pastry',
  'Fresh Produce',
  'Dairy & Refrigerated',
  'Packaged & Canned',
  'Beverages'
];

export type UrgencyLevel = 'low' | 'medium' | 'high' | 'critical';

export type RescueStatus =
  | 'available'
  | 'matched'
  | 'accepted'
  | 'pickup_scheduled'
  | 'picked_up'
  | 'delivered'
  | 'rejected'
  | 'cancelled'
  | 'expired';

export type TemperatureRequirement = 'ambient' | 'chilled' | 'frozen' | 'hot-holding';

export type UserRole = 'donor' | 'ngo' | 'admin';

export type NGOAvailability = 'active' | 'busy' | 'off-duty';
export type VerificationStatus = 'pending' | 'verified' | 'rejected';

export interface ClaimedByNGO {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  avatar: string | null;
  fleetAssigned: string | null;
  pickupTime: string | null;
}

export interface Donation {
  id: string;
  donor_id: string;
  donor_name: string;
  donor_type: string;
  food_name: string;
  category: FoodCategory;
  quantity: number;
  unit: string;
  description: string;
  food_type: string;
  storage_information: string;
  temperature_requirement: TemperatureRequirement;
  pickup_location: string;
  pickup_area: string;
  latitude: number | null;
  longitude: number | null;
  distance_miles: number | null;
  pickup_deadline: string;
  status: RescueStatus;
  urgency: UrgencyLevel;
  priority_score: number;
  hours_remaining: number;
  is_expired: boolean;
  estimated_meals: number;
  image_url: string | null;
  created_at: string;
  updated_at: string;
  claimed_by_ngo: ClaimedByNGO | null;
  matched_ngo: { id: string; name: string; matched_at: string | null } | null;
}

export interface DonationInput {
  food_name: string;
  category: FoodCategory;
  quantity: number;
  unit: string;
  description: string;
  storage_information: string;
  temperature_requirement: TemperatureRequirement;
  pickup_location: string;
  pickup_area: string;
  pickup_deadline: string;
  donor_type?: string;
  image_url?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface NGO {
  id: string;
  name: string;
  contact_person: string;
  phone: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  capacity: string;
  daily_quota_meals: number;
  accepted_categories: FoodCategory[];
  availability: NGOAvailability;
  active_drivers: number;
  refrigerated_fleet: boolean;
  fleet_assigned: string;
  rating: number;
  verification_status: VerificationStatus;
}

export interface UrgencyAnalysis {
  priority_score: number;
  urgency_level: UrgencyLevel;
  hours_remaining: number;
  is_expired: boolean;
  recommended_timeframe: string;
  explanation: string;
  handling_considerations: string[];
  safety_warnings: string[];
  suggested_action: string;
  source: string;
}

export interface NGOMatch {
  ngo_id: string;
  ngo_name: string;
  match_score: number;
  score_breakdown: { proximity_score: number; category_score: number; capacity_score: number; fleet_score: number };
  explanation: string;
  is_recommended: boolean;
  eligible: boolean;
  ineligibility_reasons: string[];
  distance_km: number | null;
  distance_source: 'coordinates' | 'donor_reported' | 'unknown';
  eta_minutes: number | null;
  remaining_capacity_meals: number;
  source: string;
}

export interface FoodSafetyCheck {
  id: number;
  stage: 'pickup' | 'delivery';
  checked_by_user_id: string | null;
  temperature_c: number | null;
  packaging_intact: boolean;
  appearance_ok: boolean;
  passed: boolean;
  notes: string;
  created_at: string;
}

export interface PickupInspection {
  passed: boolean;
  packaging_intact: boolean;
  appearance_ok: boolean;
  temperature_c: number | null;
  notes: string;
}

export interface StatusEvent {
  from_status: RescueStatus | null;
  to_status: RescueStatus;
  actor_user_id: string | null;
  note: string;
  created_at: string;
}

export interface DashboardStats {
  active_donations: number;
  pending_pickups: number;
  completed_rescues: number;
  total_meals_capacity: number;
  total_carbon_offset_kg: number;
}

export interface ImpactStats {
  meals_rescued: number;
  food_rescued_kg: number;
  carbon_offset_kg: number;
  active_donors: number;
  active_ngos: number;
  rescue_success_rate: number;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  message: string;
  /** How many identical toasts were collapsed into this one. */
  count: number;
  /** Optional in-app link (e.g. the donation a notification is about). */
  href?: string;
}

export interface AppNotification {
  id: string;
  donation_id: string | null;
  kind: string;
  title: string;
  body: string;
  created_at: string;
  read_at: string | null;
}

export type RealtimeEvent =
  | { type: 'donation.changed'; donation_id: string; status: string; from_status?: string | null; change: string }
  | { type: 'notification'; notification: AppNotification };
