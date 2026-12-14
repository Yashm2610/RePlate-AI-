export type FoodCategory = 
  | 'Cooked Meals' 
  | 'Bakery & Pastry' 
  | 'Fresh Produce' 
  | 'Dairy & Refrigerated' 
  | 'Packaged & Canned' 
  | 'Beverages';

export type UrgencyLevel = 'low' | 'medium' | 'high' | 'critical';

// Workflow statuses required: Available -> Accepted -> Pickup Scheduled -> Collected -> Completed
export type RescueStatus = 
  | 'available' 
  | 'accepted' 
  | 'pickup_scheduled' 
  | 'collected' 
  | 'completed'
  // Terminal states set by the backend (donor/admin cancellation, automatic expiry)
  | 'cancelled'
  | 'expired';

export type UserRole = 'donor' | 'ngo' | 'admin';

export interface FoodDonation {
  id: string;
  foodName: string;
  category: FoodCategory;
  quantity: number;
  unit: string;
  donorName: string;
  donorType: 'Hotel & Banquet' | 'Supermarket' | 'Corporate Cafeteria' | 'Bakery' | 'Restaurant' | 'Event Catering';
  donorAvatar: string;
  location: {
    address: string;
    area: string;
    city: string;
    distanceMiles?: number;
    coordinates?: [number, number];
  };
  pickupDeadline: string; // ISO string
  createdAt: string;
  description: string;
  storageDetails: string;
  dietaryTags: string[];
  allergens?: string[];
  temperatureRequirement: 'ambient' | 'chilled' | 'frozen' | 'hot-holding';
  urgency: UrgencyLevel;
  estimatedMeals: number;
  status: RescueStatus;
  claimedByNGO?: {
    id: string;
    name: string;
    contactPerson: string;
    phone: string;
    avatar: string;
    fleetAssigned?: string;
  };
  aiAnalysis?: {
    freshnessScore: number; // 0-100
    safeHoursRemaining: number;
    spoilageRisk: 'minimal' | 'low' | 'moderate' | 'high';
    carbonSavedKg: number;
    suggestedDistribution: string;
    qualityConfidence: number;
  };
  imageUrl?: string;
}

export interface RescueActivity {
  id: string;
  donationId: string;
  foodName: string;
  donorName: string;
  ngoName: string;
  timeAgo: string;
  status: RescueStatus;
  meals: number;
  area: string;
}

export interface ImpactStats {
  mealsRescued: number;
  foodRescuedKg: number;
  carbonOffsetKg: number;
  activeDonors: number;
  activeNGOs: number;
  rescueSuccessRate: number; // percentage
  avgMatchTimeMinutes: number;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  message: string;
}
