import { FoodDonation, RescueStatus } from '../types';
import { calculateFoodUrgency, UrgencyAnalysisResult } from './urgencyEngine';
import { rankNGOsForDonation, NGOMatchResult, PLATFORM_NGOS, NGOProfile } from './matchingEngine';

export type RadarRiskLevel = 'critical_risk' | 'high_risk' | 'moderate_risk' | 'safe_window';

export interface RescueOpportunityFactors {
  timeFeasibility: number;    // up to 30 pts (time remaining vs transit)
  ngoAvailability: number;    // up to 25 pts (compatible NGOs active & nearby)
  volumeImpact: number;       // up to 25 pts (meals saved / carbon prevented)
  handlingReadiness: number;  // up to 20 pts (storage clarity & cold-chain fleet ready)
}

export interface RadarQueueItem {
  donation: FoodDonation;
  urgency: UrgencyAnalysisResult;
  rankedNgos: NGOMatchResult[];
  topNgoMatch: NGOMatchResult;
  riskLevel: RadarRiskLevel;
  opportunityScore: number; // 0 - 100
  factors: RescueOpportunityFactors;
  recommendedAction: string;
  actionType: 'emergency_dispatch' | 'assign_ngo' | 'monitor' | 'expedite_handover' | 'completed';
  urgencyReason: string;
  hoursRemaining: number;
}

export interface RadarMetrics {
  totalMonitored: number;
  criticalAtRisk: number;
  highPriority: number;
  availableMatchesCount: number;
  avgOpportunityScore: number;
  mealsAtImmediateRisk: number;
}

/**
 * Calculates the transparent Rescue Opportunity Score (0 - 100)
 * Evaluates how salvageable and high-impact the rescue operation is:
 * 1. Time Feasibility (0-30 pts): Does the item have at least 45 mins to realistically complete pickup?
 * 2. NGO Availability (0-25 pts): Are vetted NGOs available within 5 miles that accept this category?
 * 3. Volume Impact (0-25 pts): Nutritional and environmental dividends of rescuing this batch.
 * 4. Handling Readiness (0-20 pts): Documented temperature requirements and fleet readiness.
 */
export function calculateRescueOpportunity(
  donation: FoodDonation,
  urgency: UrgencyAnalysisResult,
  rankedNgos: NGOMatchResult[]
): { score: number; factors: RescueOpportunityFactors; recommendedAction: string; actionType: RadarQueueItem['actionType'] } {
  const hours = urgency.hoursRemaining;
  const topMatch = rankedNgos[0];

  // 1. Time Feasibility (30 pts max)
  let timeFeasibility = 0;
  if (hours <= 0.3) {
    timeFeasibility = 5; // Imminent expiry, difficult to coordinate transit
  } else if (hours <= 0.75) {
    timeFeasibility = 14;
  } else if (hours <= 2.0) {
    timeFeasibility = 24; // High urgency but viable with rapid dispatch
  } else if (hours <= 6.0) {
    timeFeasibility = 30; // Optimal window
  } else {
    timeFeasibility = 26; // Abundant window
  }

  // 2. NGO Availability (25 pts max)
  let ngoAvailability = 0;
  const suitableNgos = rankedNgos.filter(r => r.matchScore >= 70);
  if (suitableNgos.length >= 3) {
    ngoAvailability = 25;
  } else if (suitableNgos.length === 2) {
    ngoAvailability = 20;
  } else if (suitableNgos.length === 1) {
    ngoAvailability = 15;
  } else {
    ngoAvailability = 6;
  }

  // 3. Volume Impact (25 pts max)
  const meals = donation.estimatedMeals || 50;
  let volumeImpact = 0;
  if (meals >= 250) {
    volumeImpact = 25;
  } else if (meals >= 120) {
    volumeImpact = 20;
  } else if (meals >= 50) {
    volumeImpact = 15;
  } else {
    volumeImpact = 10;
  }

  // 4. Handling Readiness (20 pts max)
  let handlingReadiness = 0;
  const hasSafetyDoc = (donation.storageDetails || '').length >= 10;
  const topFleetReady = topMatch && topMatch.scoreBreakdown.fleetScore >= 15;

  if (hasSafetyDoc && topFleetReady) {
    handlingReadiness = 20;
  } else if (hasSafetyDoc || topFleetReady) {
    handlingReadiness = 14;
  } else {
    handlingReadiness = 8;
  }

  const rawScore = timeFeasibility + ngoAvailability + volumeImpact + handlingReadiness;
  const score = Math.min(100, Math.max(10, Math.round(rawScore)));

  // Generate actionable platform recommendation based on current status & metrics
  let recommendedAction = '';
  let actionType: RadarQueueItem['actionType'] = 'monitor';

  if (donation.status === 'completed') {
    recommendedAction = 'Rescue fulfilled. Food safely distributed to community dining room.';
    actionType = 'completed';
  } else if (donation.status === 'collected') {
    recommendedAction = `Driver en route to distribution hub. Monitor cold-chain reception ETA.`;
    actionType = 'expedite_handover';
  } else if (donation.status === 'accepted' || donation.status === 'pickup_scheduled') {
    if (hours <= 1.5) {
      recommendedAction = `Pickup deadline is approaching (${hours}h remaining). Prioritize driver dispatch for ${donation.claimedByNGO?.name || 'assigned partner'}.`;
      actionType = 'emergency_dispatch';
    } else {
      recommendedAction = `Assigned to ${donation.claimedByNGO?.name || 'verified partner'}. Vehicle fleet dispatched.`;
      actionType = 'monitor';
    }
  } else {
    // Available status
    if (hours <= 1.5) {
      recommendedAction = `Contact nearest available NGO (${topMatch?.ngo.name || 'City Bread Relief'}) immediately for urgent rescue.`;
      actionType = 'emergency_dispatch';
    } else if (suitableNgos.length >= 3) {
      recommendedAction = `${suitableNgos.length} suitable NGOs available within 5 miles. Trigger automated dispatch broadcast.`;
      actionType = 'assign_ngo';
    } else if (suitableNgos.length > 0) {
      recommendedAction = `Recommended match: ${topMatch.ngo.name} (${topMatch.matchScore}% compatibility). Dispatch proposed.`;
      actionType = 'assign_ngo';
    } else {
      recommendedAction = 'Expand radius to regional distribution network to prevent waste.';
      actionType = 'emergency_dispatch';
    }
  }

  return {
    score,
    factors: {
      timeFeasibility,
      ngoAvailability,
      volumeImpact,
      handlingReadiness
    },
    recommendedAction,
    actionType
  };
}

/**
 * Builds the prioritized Rescue Radar Queue from actual live application donations
 */
export function buildRescueRadarQueue(
  donations: FoodDonation[],
  ngos: NGOProfile[] = PLATFORM_NGOS
): { queue: RadarQueueItem[]; metrics: RadarMetrics } {
  const queue: RadarQueueItem[] = donations.map((donation) => {
    const urgency = calculateFoodUrgency(donation);
    const rankedNgos = rankNGOsForDonation(donation, ngos);
    const topNgoMatch = rankedNgos[0];
    const opportunity = calculateRescueOpportunity(donation, urgency, rankedNgos);

    // Determine Risk Level
    let riskLevel: RadarRiskLevel = 'safe_window';
    if (donation.status !== 'completed') {
      if (urgency.hoursRemaining <= 2.0 || urgency.priorityScore >= 85) {
        riskLevel = 'critical_risk';
      } else if (urgency.hoursRemaining <= 4.5 || urgency.priorityScore >= 68) {
        riskLevel = 'high_risk';
      } else if (urgency.hoursRemaining <= 8.0 || urgency.priorityScore >= 45) {
        riskLevel = 'moderate_risk';
      }
    }

    // Explicit Reason for Urgency
    let urgencyReason = '';
    if (donation.status === 'completed') {
      urgencyReason = 'Payload successfully salvaged and delivered.';
    } else if (urgency.hoursRemaining <= 1.0) {
      urgencyReason = `Critical time window (< 60 mins remain before commercial kitchen cutoff).`;
    } else if (urgency.hoursRemaining <= 2.0) {
      urgencyReason = `Perishable ${donation.category.toLowerCase()} with rapid spoilage window (${urgency.hoursRemaining}h remaining).`;
    } else if (donation.quantity >= 100) {
      urgencyReason = `High-volume payload (~${donation.estimatedMeals} meals) requires rapid allocation before dock turnover.`;
    } else {
      urgencyReason = `Standard distribution timeline (${urgency.hoursRemaining}h remaining until pickup deadline).`;
    }

    return {
      donation,
      urgency,
      rankedNgos,
      topNgoMatch,
      riskLevel,
      opportunityScore: opportunity.score,
      factors: opportunity.factors,
      recommendedAction: opportunity.recommendedAction,
      actionType: opportunity.actionType,
      urgencyReason,
      hoursRemaining: urgency.hoursRemaining
    };
  });

  // Sort queue by urgency priority:
  // 1. Uncompleted items first
  // 2. Highest urgency score & shortest hours remaining first
  queue.sort((a, b) => {
    // If one is completed and one is not, put uncompleted first
    if (a.donation.status === 'completed' && b.donation.status !== 'completed') return 1;
    if (b.donation.status === 'completed' && a.donation.status !== 'completed') return -1;

    // Highest urgency score first
    if (b.urgency.priorityScore !== a.urgency.priorityScore) {
      return b.urgency.priorityScore - a.urgency.priorityScore;
    }
    // Then lowest time remaining
    return a.hoursRemaining - b.hoursRemaining;
  });

  // Calculate high-level platform radar metrics
  const activeItems = queue.filter(q => q.donation.status !== 'completed');
  const criticalItems = activeItems.filter(q => q.riskLevel === 'critical_risk');
  const highItems = activeItems.filter(q => q.riskLevel === 'high_risk');
  const totalMealsAtRisk = criticalItems.reduce((sum, q) => sum + q.donation.estimatedMeals, 0);

  const avgOpportunity = queue.length > 0
    ? Math.round(queue.reduce((sum, q) => sum + q.opportunityScore, 0) / queue.length)
    : 85;

  const availableMatches = activeItems.filter(q => q.rankedNgos.some(r => r.isRecommended)).length;

  return {
    queue,
    metrics: {
      totalMonitored: queue.length,
      criticalAtRisk: criticalItems.length,
      highPriority: highItems.length,
      availableMatchesCount: availableMatches,
      avgOpportunityScore: avgOpportunity,
      mealsAtImmediateRisk: totalMealsAtRisk
    }
  };
}

