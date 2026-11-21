import { FoodCategory, UrgencyLevel, FoodDonation } from '../types';
import { checkFoodSafety, FoodSafetyCheckResult } from './foodSafety';

export interface UrgencyAnalysisResult {
  priorityScore: number; // 0 - 100
  urgencyLevel: UrgencyLevel;
  hoursRemaining: number;
  recommendedTimeframe: string;
  explanation: string;
  handlingConsiderations: string[];
  safetyWarnings: string[];
  suggestedAction: string;
  source: 'deterministic_engine'; // Explicitly identifies deterministic engine
}

/**
 * FEATURE 1: FOOD URGENCY ENGINE
 * Deterministic rules based on:
 * - Time remaining until pickup deadline
 * - Food category & perishability decay curve
 * - Quantity impact weighting
 * - Storage & temperature details
 */
export function calculateFoodUrgency(
  donation: Pick<FoodDonation, 'category' | 'pickupDeadline' | 'quantity' | 'storageDetails' | 'temperatureRequirement' | 'foodName'>
): UrgencyAnalysisResult {
  const deadlineTime = new Date(donation.pickupDeadline).getTime();
  const now = Date.now();
  const diffMs = deadlineTime - now;
  const hoursRemaining = Math.max(0.1, Number((diffMs / (3600 * 1000)).toFixed(2)));

  // Safety checks
  const safety = checkFoodSafety(donation.category, donation.storageDetails, donation.temperatureRequirement);

  // Category vulnerability weight (0 to 100 scale factor)
  // Perishable cooked meals and dairy expire significantly faster
  const categoryRiskWeights: Record<FoodCategory, number> = {
    'Cooked Meals': 1.0,
    'Dairy & Refrigerated': 0.85,
    'Bakery & Pastry': 0.65,
    'Fresh Produce': 0.50,
    'Beverages': 0.40,
    'Packaged & Canned': 0.20
  };

  const riskMultiplier = categoryRiskWeights[donation.category] || 0.5;

  // 1. Time Decay Scoring (Deterministic non-linear curve)
  // Under 2 hours = 90-100 base
  // 2 - 4 hours = 75-89 base
  // 4 - 8 hours = 50-74 base
  // 8 - 24 hours = 25-49 base
  // > 24 hours = < 25 base
  let timeScore = 0;
  if (hoursRemaining <= 1.0) {
    timeScore = 98;
  } else if (hoursRemaining <= 2.0) {
    timeScore = 90 + Math.round((2.0 - hoursRemaining) * 8);
  } else if (hoursRemaining <= 4.0) {
    timeScore = 75 + Math.round((4.0 - hoursRemaining) * 7.5);
  } else if (hoursRemaining <= 8.0) {
    timeScore = 50 + Math.round((8.0 - hoursRemaining) * 6.25);
  } else if (hoursRemaining <= 24.0) {
    timeScore = 25 + Math.round((24.0 - hoursRemaining) * 1.5);
  } else {
    timeScore = Math.max(5, 25 - Math.round(hoursRemaining - 24));
  }

  // 2. Quantity Weighting: larger quantities have greater societal & environmental urgency
  const quantityBoost = Math.min(10, Math.round(Math.log10(Math.max(1, donation.quantity)) * 3.5));

  // 3. Temperature & storage factor
  let tempFactor = 0;
  if (donation.temperatureRequirement === 'hot-holding' || donation.temperatureRequirement === 'chilled') {
    tempFactor = 6;
  }

  // Final deterministic composite score clamped to 0–100
  const rawScore = (timeScore * 0.70) + (timeScore * riskMultiplier * 0.20) + quantityBoost + tempFactor;
  const priorityScore = Math.min(100, Math.max(5, Math.round(rawScore)));

  // Urgency Classification
  let urgencyLevel: UrgencyLevel = 'low';
  let recommendedTimeframe = 'Within 24 hours';
  let suggestedAction = 'Schedule standard evening or next-day volunteer transport.';

  if (priorityScore >= 85 || hoursRemaining <= 2.0) {
    urgencyLevel = 'critical';
    recommendedTimeframe = `Immediate dispatch (within ${Math.max(15, Math.round(hoursRemaining * 40))} minutes)`;
    suggestedAction = 'Trigger emergency van dispatch and priority push notification to closest dining shelter.';
  } else if (priorityScore >= 68 || hoursRemaining <= 4.0) {
    urgencyLevel = 'high';
    recommendedTimeframe = 'Within 1.5 – 3 hours';
    suggestedAction = 'Direct to active evening dinner distribution kitchen.';
  } else if (priorityScore >= 45 || hoursRemaining <= 8.0) {
    urgencyLevel = 'medium';
    recommendedTimeframe = 'Within 4 – 6 hours';
    suggestedAction = 'Allocate to regular pantry intake queue for evening preparation.';
  } else {
    urgencyLevel = 'low';
    recommendedTimeframe = 'Within 12 – 24 hours';
    suggestedAction = 'Route to regional redistribution warehouse or family pantry hamper packaging.';
  }

  // Detailed human-readable explanation
  const explanation = `Priority score of ${priorityScore}/100 generated deterministically. ` +
    `Item has ${hoursRemaining}h remaining before pickup deadline. As "${donation.category}", ` +
    `perishability decay sensitivity is ${Math.round(riskMultiplier * 100)}%. ` +
    `Quantity of ${donation.quantity} units adds a +${quantityBoost} impact weight factor.`;

  return {
    priorityScore,
    urgencyLevel,
    hoursRemaining,
    recommendedTimeframe,
    explanation,
    handlingConsiderations: safety.handlingConsiderations,
    safetyWarnings: safety.warnings,
    suggestedAction,
    source: 'deterministic_engine'
  };
}

