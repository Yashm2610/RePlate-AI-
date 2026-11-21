import { FoodCategory, UrgencyLevel, FoodDonation } from '../types';

export interface FoodSafetyCheckResult {
  hasSufficientSafetyInfo: boolean;
  warnings: string[];
  handlingConsiderations: string[];
  safeHoldingTempDescription: string;
  isPerishable: boolean;
}

/**
 * Evaluates storage and food safety information.
 * Never claims food is safe based solely on AI: provides handling considerations,
 * highlights missing storage data, and flags strict compliance requirements.
 */
export function checkFoodSafety(
  category: FoodCategory,
  storageDetails: string,
  temperatureRequirement: 'ambient' | 'chilled' | 'frozen' | 'hot-holding'
): FoodSafetyCheckResult {
  const warnings: string[] = [];
  const handlingConsiderations: string[] = [];
  const detailsLower = (storageDetails || '').toLowerCase();

  const isPerishable = category === 'Cooked Meals' || category === 'Dairy & Refrigerated';

  // Warnings for insufficient safety information
  if (!storageDetails || storageDetails.trim().length < 10) {
    warnings.push('CRITICAL: Missing specific food safety holding details. Physical inspection and temperature verification required upon pickup.');
  }

  if (category === 'Cooked Meals') {
    if (!detailsLower.includes('°') && !detailsLower.includes('deg') && !detailsLower.includes('temp') && !detailsLower.includes('held') && !detailsLower.includes('warm')) {
      warnings.push('Cooked meals require documented temperature monitoring during holding and transport.');
    }
    handlingConsiderations.push('Keep hot-held meals at 60°C (140°F) or above, or rapid-chill below 4°C within 2 hours.');
    handlingConsiderations.push('Must be transported in insulated thermal carriers (cambro style).');
  } else if (category === 'Dairy & Refrigerated') {
    if (!detailsLower.includes('chilled') && !detailsLower.includes('refrigerat') && !detailsLower.includes('cold') && !detailsLower.includes('4°') && !detailsLower.includes('2°')) {
      warnings.push('Dairy items lack documented refrigeration verification.');
    }
    handlingConsiderations.push('Cold chain must be maintained at 2°C – 4°C (36°F – 39°F) from dock to pantry cooler.');
  } else if (category === 'Bakery & Pastry') {
    handlingConsiderations.push('Protect against ambient humidity and contamination using clean food-grade liners.');
  } else if (category === 'Fresh Produce') {
    handlingConsiderations.push('Inspect for integrity; store in well-ventilated crates away from direct sunlight.');
  } else {
    handlingConsiderations.push('Verify packaging integrity and factory seals prior to serving.');
  }

  // Temperature specific guidelines
  let safeHoldingTempDescription = 'Ambient room temperature (18°C – 22°C)';
  if (temperatureRequirement === 'chilled') {
    safeHoldingTempDescription = 'Constant refrigeration: 1°C to 4°C';
  } else if (temperatureRequirement === 'hot-holding') {
    safeHoldingTempDescription = 'Hot holding: minimum 63°C (145°F)';
  } else if (temperatureRequirement === 'frozen') {
    safeHoldingTempDescription = 'Deep freeze: -18°C or below';
  }

  return {
    hasSufficientSafetyInfo: warnings.length === 0,
    warnings,
    handlingConsiderations,
    safeHoldingTempDescription,
    isPerishable
  };
}

