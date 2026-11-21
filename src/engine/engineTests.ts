import { calculateFoodUrgency } from './urgencyEngine';
import { rankNGOsForDonation, PLATFORM_NGOS } from './matchingEngine';
import { checkFoodSafety } from './foodSafety';
import { queryRescueAssistant } from './aiAssistant';
import { FoodDonation } from '../types';

/**
 * Self-contained Test Suite for Food Rescue Engine
 * Verifies:
 * 1. Urgency engine score calculation and deadline decay
 * 2. Missing safety warnings trigger
 * 3. NGO matching scores and ranking order
 * 4. AI assistant deterministic responses
 */
export function runEngineTests(): { passed: number; failed: number; results: string[] } {
  let passed = 0;
  let failed = 0;
  const results: string[] = [];

  function assert(condition: boolean, testName: string) {
    if (condition) {
      passed++;
      results.push(`✓ PASS: ${testName}`);
    } else {
      failed++;
      results.push(`✗ FAIL: ${testName}`);
    }
  }

  // --- Test 1: Food Safety Engine Flags Missing Details ---
  const safetyMissing = checkFoodSafety('Cooked Meals', '', 'hot-holding');
  assert(!safetyMissing.hasSufficientSafetyInfo, 'Food safety flags missing storage details as critical');
  assert(safetyMissing.warnings.length > 0, 'Food safety emits warning for missing temperature documentation');

  const safetyAdequate = checkFoodSafety('Cooked Meals', 'Held in cambro warmer at 65°C hot holding', 'hot-holding');
  assert(safetyAdequate.hasSufficientSafetyInfo, 'Food safety verifies compliant temperature holding details');

  // --- Test 2: Urgency Engine Deterministic Rules ---
  const mockDonationCritical: FoodDonation = {
    id: 'TEST-1',
    foodName: 'Hot Catering Buffet',
    category: 'Cooked Meals',
    quantity: 60,
    unit: 'boxes',
    donorName: 'Test Hotel',
    donorType: 'Hotel & Banquet',
    donorAvatar: '',
    location: { address: '123 Main St', area: 'Downtown', city: 'Metro' },
    pickupDeadline: new Date(Date.now() + 1.2 * 3600 * 1000).toISOString(), // 1.2 hrs remaining
    createdAt: new Date().toISOString(),
    description: 'Hot banquet trays',
    storageDetails: '65°C held',
    dietaryTags: [],
    temperatureRequirement: 'hot-holding',
    urgency: 'critical',
    estimatedMeals: 60,
    status: 'available'
  };

  const urgencyCritical = calculateFoodUrgency(mockDonationCritical);
  assert(urgencyCritical.priorityScore >= 85, `Critical item receives high priority score (Actual: ${urgencyCritical.priorityScore})`);
  assert(urgencyCritical.urgencyLevel === 'critical', 'Item under 2 hours is classified as critical urgency');
  assert(urgencyCritical.source === 'deterministic_engine', 'Urgency engine labels source as deterministic_engine');

  // Non-perishable with 20h deadline
  const mockDonationLow: FoodDonation = {
    ...mockDonationCritical,
    id: 'TEST-2',
    foodName: 'Canned Beans & Grains',
    category: 'Packaged & Canned',
    pickupDeadline: new Date(Date.now() + 20 * 3600 * 1000).toISOString(),
    temperatureRequirement: 'ambient'
  };

  const urgencyLow = calculateFoodUrgency(mockDonationLow);
  assert(urgencyLow.priorityScore < 60, `Canned item with 20h has lower priority score (Actual: ${urgencyLow.priorityScore})`);
  assert(urgencyLow.urgencyLevel === 'low' || urgencyLow.urgencyLevel === 'medium', 'Long deadline canned item classified as low/medium');

  // --- Test 3: NGO Matching Engine Ranking & Transparent Scoring ---
  const rankedNgos = rankNGOsForDonation(mockDonationCritical, PLATFORM_NGOS);
  assert(rankedNgos.length === PLATFORM_NGOS.length, 'All platform NGOs are ranked');
  assert(rankedNgos[0].matchScore >= rankedNgos[1].matchScore, 'NGOs are sorted descending by match score');
  assert(rankedNgos[0].explanation.includes('Recommended because'), 'NGO match includes human-readable explanation');
  assert(rankedNgos[0].scoreBreakdown.proximityScore > 0, 'Proximity breakdown is calculated');
  assert(rankedNgos[0].scoreBreakdown.categoryScore > 0, 'Category breakdown is calculated');

  // --- Test 4: AI Rescue Assistant ---
  const assistantUrgentRes = queryRescueAssistant('Which donations require immediate pickup?', [mockDonationCritical, mockDonationLow]);
  assert(assistantUrgentRes.isDeterministicFallback, 'AI Assistant identifies as deterministic fallback');
  assert(assistantUrgentRes.matchedDonations?.length === 1, 'AI Assistant identifies the single critical donation');

  const assistantNGO = queryRescueAssistant('Which NGO is best suited for this donation?', [mockDonationCritical], mockDonationCritical);
  assert(assistantNGO.recommendedNGOs !== undefined && assistantNGO.recommendedNGOs.length > 0, 'Assistant returns top NGO recommendation');

  return { passed, failed, results };
}

