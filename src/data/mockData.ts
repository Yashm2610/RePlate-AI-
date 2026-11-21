import { FoodDonation, RescueActivity, ImpactStats } from '../types';

export const INITIAL_DONATIONS: FoodDonation[] = [
  {
    id: 'DON-8492',
    foodName: 'Artisan Sourdough & Viennoiserie Assortment',
    category: 'Bakery & Pastry',
    quantity: 45,
    unit: 'boxes (~180 loaves/pastries)',
    donorName: 'L\'Atelier Boulangerie & Cafe',
    donorType: 'Bakery',
    donorAvatar: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=120&h=120&q=80',
    location: {
      address: '450 North Michigan Ave, Suite 102',
      area: 'Downtown Core',
      city: 'Metro City',
      distanceMiles: 1.4
    },
    pickupDeadline: new Date(Date.now() + 2.5 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    description: 'Freshly baked this morning; leftover artisanal rustic batards, whole grain loaves, and chocolate brioches in bakery crates. Perfectly edible, crisp crust.',
    storageDetails: 'Keep in dry room temperature in provided moisture-safe liner cartons.',
    dietaryTags: ['Vegetarian', 'Contains Gluten', 'Dairy-Free Options'],
    allergens: ['Wheat', 'Trace tree nuts'],
    temperatureRequirement: 'ambient',
    urgency: 'high',
    estimatedMeals: 140,
    status: 'available',
    aiAnalysis: {
      freshnessScore: 94,
      safeHoursRemaining: 18,
      spoilageRisk: 'minimal',
      carbonSavedKg: 95.4,
      suggestedDistribution: 'Optimal for daytime youth community centers and homeless shelters within 4 miles.',
      qualityConfidence: 98
    },
    imageUrl: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=80'
  },
  {
    id: 'DON-8495',
    foodName: 'Prepared Mediterranean Buffet Trays & Grain Bowls',
    category: 'Cooked Meals',
    quantity: 28,
    unit: 'hotel pans (approx 75kg)',
    donorName: 'The Grand Hyatt Pavilion Catering',
    donorType: 'Hotel & Banquet',
    donorAvatar: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=120&h=120&q=80',
    location: {
      address: '700 Grand Plaza Way',
      area: 'Financial District',
      city: 'Metro City',
      distanceMiles: 2.1
    },
    pickupDeadline: new Date(Date.now() + 1.2 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    description: 'High-end catered corporate luncheon excess. Lemon herb chicken, roasted za\'atar vegetables, quinoa pilaf, and roasted chickpea hummus. Kept strictly in temperature-controlled cambro warmers.',
    storageDetails: 'Hot-held at 64°C (147°F) until collection. Requires rapid transport with insulated thermal carriers.',
    dietaryTags: ['Halal Certified', 'Gluten-Free Options', 'High Protein'],
    allergens: ['Sesame (hummus)'],
    temperatureRequirement: 'hot-holding',
    urgency: 'critical',
    estimatedMeals: 180,
    status: 'available',
    aiAnalysis: {
      freshnessScore: 98,
      safeHoursRemaining: 3.5,
      spoilageRisk: 'low',
      carbonSavedKg: 210.8,
      suggestedDistribution: 'Priority dispatch recommended to urban dining halls with active dinner service.',
      qualityConfidence: 96
    },
    imageUrl: 'https://images.unsplash.com/photo-1555244162-803834f70033?auto=format&fit=crop&w=600&q=80'
  },
  {
    id: 'DON-8488',
    foodName: 'Hydroponic Greens, Heirloom Tomatoes & Organic Berries',
    category: 'Fresh Produce',
    quantity: 120,
    unit: 'produce crates (~160kg)',
    donorName: 'Verdant Harvest Grocers & Co.',
    donorType: 'Supermarket',
    donorAvatar: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=120&h=120&q=80',
    location: {
      address: '1240 Market Square Boulevard',
      area: 'Westside Market Quarter',
      city: 'Metro City',
      distanceMiles: 3.8
    },
    pickupDeadline: new Date(Date.now() + 6 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 110 * 60 * 1000).toISOString(),
    description: 'Crisp romaine, Tuscan kale bunches, organic strawberries and vine cherry tomatoes. Surpluses from daily distribution cycle. Peak nutrition.',
    storageDetails: 'Refrigerated loading dock at 4°C. Ready for refrigerated van or insulated pickup.',
    dietaryTags: ['Organic', 'Vegan', 'Raw Whole Food'],
    temperatureRequirement: 'chilled',
    urgency: 'medium',
    estimatedMeals: 310,
    status: 'accepted',
    claimedByNGO: {
      id: 'NGO-102',
      name: 'City Bread & Shelter Relief',
      contactPerson: 'David Chen, Logistics Lead',
      phone: '+1 (555) 349-8812',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&h=120&q=80',
      fleetAssigned: 'Transit Van #04 (Refrigerated)'
    },
    aiAnalysis: {
      freshnessScore: 91,
      safeHoursRemaining: 48,
      spoilageRisk: 'minimal',
      carbonSavedKg: 142.0,
      suggestedDistribution: 'Direct to neighborhood food pantry grocery distribution boxes.',
      qualityConfidence: 94
    },
    imageUrl: 'https://images.unsplash.com/photo-1610348725531-843dff563e2c?auto=format&fit=crop&w=600&q=80'
  },
  {
    id: 'DON-8481',
    foodName: 'Greek Yogurts, Artisanal Oat Milk & Cheeses',
    category: 'Dairy & Refrigerated',
    quantity: 60,
    unit: 'cartons',
    donorName: 'Pacific Rim Natural Foods',
    donorType: 'Supermarket',
    donorAvatar: 'https://images.unsplash.com/photo-1578916171728-46686eac8d58?auto=format&fit=crop&w=120&h=120&q=80',
    location: {
      address: '880 Oceanway Avenue',
      area: 'Harbor District',
      city: 'Metro City',
      distanceMiles: 5.2
    },
    pickupDeadline: new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 180 * 60 * 1000).toISOString(),
    description: 'Individual unsweetened greek yogurts (best by date in 5 days), barista-grade oat milk cartons, pasteurized cheddar blocks.',
    storageDetails: 'Must remain chilled at 2-5°C.',
    dietaryTags: ['Vegetarian', 'High Calcium'],
    allergens: ['Dairy / Lactose (yogurt, cheese)'],
    temperatureRequirement: 'chilled',
    urgency: 'low',
    estimatedMeals: 120,
    status: 'pickup_scheduled',
    claimedByNGO: {
      id: 'NGO-108',
      name: 'Southside Family Food Alliance',
      contactPerson: 'Elena Rostova',
      phone: '+1 (555) 672-9104',
      avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=120&h=120&q=80',
      fleetAssigned: 'EcoCargo Electric Van #2'
    },
    aiAnalysis: {
      freshnessScore: 96,
      safeHoursRemaining: 72,
      spoilageRisk: 'minimal',
      carbonSavedKg: 88.5,
      suggestedDistribution: 'Family breakfast care hampers and senior center morning provisions.',
      qualityConfidence: 99
    },
    imageUrl: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=600&q=80'
  },
  {
    id: 'DON-8475',
    foodName: 'Hot Sandwiches, Wraps & Seasonal Grain Salads',
    category: 'Cooked Meals',
    quantity: 85,
    unit: 'boxes',
    donorName: 'Apex Tech HQ Executive Dining',
    donorType: 'Corporate Cafeteria',
    donorAvatar: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=120&h=120&q=80',
    location: {
      address: '100 Innovation Way, Bldg 3 Dock',
      area: 'Silicon Tech Park',
      city: 'Metro City',
      distanceMiles: 4.5
    },
    pickupDeadline: new Date(Date.now() + 1.8 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 50 * 60 * 1000).toISOString(),
    description: 'Pre-boxed gourmet turkey cranberry wraps, roasted veggie panini, and quinoa bowls with balsamic dressing. Prepared 2 hours ago under certified sanitization protocol.',
    storageDetails: 'Insulated hot/cold holding bags. Ready at loading bay B.',
    dietaryTags: ['Individually Sealed', 'Nut-Free', 'Clear Allergen Labels'],
    temperatureRequirement: 'ambient',
    urgency: 'critical',
    estimatedMeals: 85,
    status: 'available',
    aiAnalysis: {
      freshnessScore: 95,
      safeHoursRemaining: 4,
      spoilageRisk: 'low',
      carbonSavedKg: 105.2,
      suggestedDistribution: 'Direct to transitional housing facility dinner line.',
      qualityConfidence: 97
    },
    imageUrl: 'https://images.unsplash.com/photo-1509722747041-616f39b57569?auto=format&fit=crop&w=600&q=80'
  },
  {
    id: 'DON-8469',
    foodName: 'Canned Pulses, Whole Grains & Pantry Staples',
    category: 'Packaged & Canned',
    quantity: 400,
    unit: 'units',
    donorName: 'Metro Food Distributors Logistics',
    donorType: 'Supermarket',
    donorAvatar: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=120&h=120&q=80',
    location: {
      address: '3200 Industrial Parkway',
      area: 'Logistics Hub South',
      city: 'Metro City',
      distanceMiles: 7.9
    },
    pickupDeadline: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 240 * 60 * 1000).toISOString(),
    description: 'Surplus dry chickpeas, organic black beans, crushed San Marzano tomatoes, and jasmine rice bags. Outer packaging cosmetic misprint, contents pristine.',
    storageDetails: 'Palletized, dry warehouse storage. Forklift loading available.',
    dietaryTags: ['Vegan', 'Shelf-Stable', 'High Fiber'],
    temperatureRequirement: 'ambient',
    urgency: 'low',
    estimatedMeals: 800,
    status: 'collected',
    claimedByNGO: {
      id: 'NGO-105',
      name: 'Second Plate Community Kitchens',
      contactPerson: 'Marcus Vance',
      phone: '+1 (555) 438-2910',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=120&h=120&q=80',
      fleetAssigned: 'Truck B-12'
    },
    aiAnalysis: {
      freshnessScore: 99,
      safeHoursRemaining: 720,
      spoilageRisk: 'minimal',
      carbonSavedKg: 540.0,
      suggestedDistribution: 'Stocking central redistribution pantry for upcoming weekend supply kits.',
      qualityConfidence: 100
    },
    imageUrl: 'https://images.unsplash.com/photo-1584473457406-624048518851?auto=format&fit=crop&w=600&q=80'
  },
  {
    id: 'DON-8452',
    foodName: 'Fresh Pressed Juice & Organic Smoothie Bottles',
    category: 'Beverages',
    quantity: 150,
    unit: 'bottles',
    donorName: 'Green Vitality Organics',
    donorType: 'Restaurant',
    donorAvatar: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=120&h=120&q=80',
    location: {
      address: '220 Market Way',
      area: 'Midtown',
      city: 'Metro City',
      distanceMiles: 2.8
    },
    pickupDeadline: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 300 * 60 * 1000).toISOString(),
    description: 'Cold-pressed apple ginger kale and berry pomegranate bottles bottled yesterday.',
    storageDetails: 'Kept chilled in cold storage display.',
    dietaryTags: ['Vegan', 'Cold Pressed', 'Raw'],
    temperatureRequirement: 'chilled',
    urgency: 'low',
    estimatedMeals: 150,
    status: 'completed',
    claimedByNGO: {
      id: 'NGO-102',
      name: 'City Bread & Shelter Relief',
      contactPerson: 'David Chen, Logistics Lead',
      phone: '+1 (555) 349-8812',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&h=120&q=80',
      fleetAssigned: 'Transit Van #04'
    },
    aiAnalysis: {
      freshnessScore: 96,
      safeHoursRemaining: 36,
      spoilageRisk: 'low',
      carbonSavedKg: 120.0,
      suggestedDistribution: 'Direct to youth breakfast programs.',
      qualityConfidence: 98
    },
    imageUrl: 'https://images.unsplash.com/photo-1600271886742-f049cd451bba?auto=format&fit=crop&w=600&q=80'
  }
];

export const SAMPLE_NGOS = [
  {
    id: 'NGO-102',
    name: 'City Bread & Shelter Relief',
    capacity: '800 meals/day',
    verified: true,
    rating: 4.9,
    activeDrivers: 6,
    avgResponseMinutes: 11,
    focus: 'Homeless shelters & daily warm meal soup kitchens'
  },
  {
    id: 'NGO-105',
    name: 'Second Plate Community Kitchens',
    capacity: '1,500 meals/day',
    verified: true,
    rating: 4.95,
    activeDrivers: 12,
    avgResponseMinutes: 8,
    focus: 'Large batch community kitchens & food boxes'
  },
  {
    id: 'NGO-108',
    name: 'Southside Family Food Alliance',
    capacity: '450 meals/day',
    verified: true,
    rating: 4.85,
    activeDrivers: 4,
    avgResponseMinutes: 16,
    focus: 'Low-income family groceries & child nutrition'
  },
  {
    id: 'NGO-112',
    name: 'Haven Elder Care Provisions',
    capacity: '320 meals/day',
    verified: true,
    rating: 4.92,
    activeDrivers: 3,
    avgResponseMinutes: 15,
    focus: 'Senior nourishment & low-sodium prepared food'
  }
];
