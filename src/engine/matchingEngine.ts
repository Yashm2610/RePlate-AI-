import { FoodCategory, FoodDonation } from '../types';

export interface NGOProfile {
  id: string;
  name: string;
  capacity: string; // e.g. "800 meals/day"
  dailyQuotaMeals: number;
  verified: boolean;
  rating: number;
  activeDrivers: number;
  avgResponseMinutes: number;
  focus: string;
  acceptedCategories: FoodCategory[];
  refrigeratedFleet: boolean;
  distanceMiles: number; // distance from donation
}

export interface NGOMatchResult {
  ngo: NGOProfile;
  matchScore: number; // 0 - 100
  scoreBreakdown: {
    proximityScore: number;    // up to 30 pts
    categoryScore: number;     // up to 30 pts
    capacityScore: number;     // up to 20 pts
    fleetScore: number;        // up to 20 pts
  };
  explanation: string;
  isRecommended: boolean;
  source: 'deterministic_engine';
}

export const PLATFORM_NGOS: NGOProfile[] = [
  {
    id: 'NGO-102',
    name: 'City Bread & Shelter Relief',
    capacity: '800 meals/day',
    dailyQuotaMeals: 800,
    verified: true,
    rating: 4.9,
    activeDrivers: 6,
    avgResponseMinutes: 11,
    focus: 'Homeless shelters & daily warm meal soup kitchens',
    acceptedCategories: ['Cooked Meals', 'Bakery & Pastry', 'Fresh Produce', 'Dairy & Refrigerated', 'Beverages'],
    refrigeratedFleet: true,
    distanceMiles: 1.8
  },
  {
    id: 'NGO-105',
    name: 'Second Plate Community Kitchens',
    capacity: '1,500 meals/day',
    dailyQuotaMeals: 1500,
    verified: true,
    rating: 4.95,
    activeDrivers: 12,
    avgResponseMinutes: 8,
    focus: 'Large batch community kitchens & food boxes',
    acceptedCategories: ['Cooked Meals', 'Bakery & Pastry', 'Fresh Produce', 'Packaged & Canned'],
    refrigeratedFleet: true,
    distanceMiles: 3.2
  },
  {
    id: 'NGO-108',
    name: 'Southside Family Food Alliance',
    capacity: '450 meals/day',
    dailyQuotaMeals: 450,
    verified: true,
    rating: 4.85,
    activeDrivers: 4,
    avgResponseMinutes: 16,
    focus: 'Low-income family groceries & child nutrition',
    acceptedCategories: ['Fresh Produce', 'Dairy & Refrigerated', 'Packaged & Canned', 'Beverages', 'Bakery & Pastry'],
    refrigeratedFleet: false,
    distanceMiles: 4.6
  },
  {
    id: 'NGO-112',
    name: 'Haven Elder Care Provisions',
    capacity: '320 meals/day',
    dailyQuotaMeals: 320,
    verified: true,
    rating: 4.92,
    activeDrivers: 3,
    avgResponseMinutes: 15,
    focus: 'Senior nourishment & low-sodium prepared food',
    acceptedCategories: ['Cooked Meals', 'Dairy & Refrigerated', 'Bakery & Pastry'],
    refrigeratedFleet: false,
    distanceMiles: 6.5
  }
];

/**
 * FEATURE 2: NGO MATCHING ENGINE
 * Deterministic scoring algorithm evaluating:
 * 1. Proximity / distance (up to 30 pts)
 * 2. Food category compatibility (up to 30 pts)
 * 3. Capacity vs donation quantity (up to 20 pts)
 * 4. Refrigeration & fleet readiness (up to 20 pts)
 */
export function rankNGOsForDonation(
  donation: FoodDonation,
  ngoList: NGOProfile[] = PLATFORM_NGOS
): NGOMatchResult[] {
  const donationDistance = donation.location?.distanceMiles || 2.0;

  const results: NGOMatchResult[] = ngoList.map((ngo) => {
    // 1. Proximity Scoring (30 pts max)
    // Distance within 2 miles = 30; drops with radius
    const effectiveDistance = ngo.distanceMiles || donationDistance;
    let proximityScore = 0;
    if (effectiveDistance <= 2.0) {
      proximityScore = 30;
    } else if (effectiveDistance <= 4.0) {
      proximityScore = 25;
    } else if (effectiveDistance <= 6.0) {
      proximityScore = 18;
    } else if (effectiveDistance <= 10.0) {
      proximityScore = 10;
    } else {
      proximityScore = 4;
    }

    // 2. Category Compatibility (30 pts max)
    let categoryScore = 0;
    const acceptsCategory = ngo.acceptedCategories.includes(donation.category);
    if (acceptsCategory) {
      categoryScore = 30;
    } else {
      categoryScore = 5; // Minimal fallback if desperately needed
    }

    // 3. Capacity vs Quantity (20 pts max)
    let capacityScore = 0;
    const requiredMeals = donation.estimatedMeals || donation.quantity;
    if (ngo.dailyQuotaMeals >= requiredMeals * 1.5) {
      capacityScore = 20; // Plenty of room
    } else if (ngo.dailyQuotaMeals >= requiredMeals) {
      capacityScore = 15; // Tight fit but handles it
    } else {
      capacityScore = 6;  // Over capacity risk
    }

    // 4. Fleet & Temperature Readiness (20 pts max)
    let fleetScore = 0;
    const requiresColdOrHot = donation.temperatureRequirement === 'chilled' || donation.temperatureRequirement === 'hot-holding';
    if (requiresColdOrHot) {
      if (ngo.refrigeratedFleet) {
        fleetScore = 20;
      } else {
        fleetScore = 5; // Risk of temperature violation
      }
    } else {
      // Ambient items can be taken by any fleet
      fleetScore = ngo.activeDrivers >= 4 ? 20 : 15;
    }

    const totalScore = Math.min(100, Math.max(10, proximityScore + categoryScore + capacityScore + fleetScore));

    // Transparent, explainable sentence construction
    const distanceKm = (effectiveDistance * 1.609).toFixed(1);
    const reasons: string[] = [];
    if (effectiveDistance <= 3.0) {
      reasons.push(`located within ${distanceKm} km`);
    } else {
      reasons.push(`located ${distanceKm} km away`);
    }

    if (acceptsCategory) {
      reasons.push(`specifically handles ${donation.category.toLowerCase()}`);
    } else {
      reasons.push(`does not typically specialize in ${donation.category.toLowerCase()}`);
    }

    if (capacityScore >= 15) {
      reasons.push(`has ample intake quota (${ngo.capacity})`);
    }

    if (requiresColdOrHot && ngo.refrigeratedFleet) {
      reasons.push('operates active certified refrigerated transport');
    }

    const explanation = `Recommended because this organization is ${reasons.join(', ')}. Overall compatibility score: ${totalScore}/100.`;

    return {
      ngo,
      matchScore: totalScore,
      scoreBreakdown: {
        proximityScore,
        categoryScore,
        capacityScore,
        fleetScore
      },
      explanation,
      isRecommended: totalScore >= 75,
      source: 'deterministic_engine'
    };
  });

  // Sort descending by match score
  return results.sort((a, b) => b.matchScore - a.matchScore);
}

