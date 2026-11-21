import { FoodCategory, FoodDonation, RescueStatus } from '../types';

// Centralized API Base URL supporting both Vite environment variable and fallback to deployed Render backend
const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 
  (import.meta.env.MODE === 'production' 
    ? 'https://replate-ai-backend.onrender.com/api' 
    : 'https://replate-ai-backend.onrender.com/api')
).replace(/\/+$/, '');

// Transform backend donation entity into frontend FoodDonation interface
export function transformBackendDonation(item: any): FoodDonation {
  return {
    id: item.id,
    foodName: item.food_name || item.foodName,
    category: item.category as FoodCategory,
    quantity: item.quantity,
    unit: item.unit,
    donorName: item.donor_name || item.donorName || "L'Atelier Culinary & Banquet Group",
    donorType: item.donor_type || item.donorType || 'Commercial Kitchen',
    donorAvatar: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=120&h=120&q=80',
    location: {
      address: item.pickup_location || item.location?.address || '450 North Michigan Ave',
      area: item.pickup_area || item.location?.area || 'Downtown Core',
      city: 'Metro City',
      distanceMiles: item.distance_miles || item.location?.distanceMiles || 1.8
    },
    pickupDeadline: item.pickup_deadline || item.pickupDeadline,
    createdAt: item.created_at || item.createdAt || new Date().toISOString(),
    description: item.description || '',
    storageDetails: item.storage_information || item.storageDetails || '',
    dietaryTags: ['Inspected Safe', 'Verified Batch'],
    temperatureRequirement: item.temperature_requirement || item.temperatureRequirement || 'ambient',
    urgency: item.urgency || 'medium',
    estimatedMeals: item.estimated_meals || item.estimatedMeals || Math.round(item.quantity * 1.5),
    status: item.status as RescueStatus,
    claimedByNGO: item.claimed_by_ngo || item.claimedByNGO || undefined,
    imageUrl: item.image_url || item.imageUrl || (
      item.category === 'Bakery & Pastry'
        ? 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=80'
        : 'https://images.unsplash.com/photo-1555244162-803834f70033?auto=format&fit=crop&w=600&q=80'
    )
  };
}

export const api = {
  // 1. Get all donations
  async getDonations(params?: { category?: string; status?: string; search?: string }): Promise<FoodDonation[]> {
    const query = new URLSearchParams();
    if (params?.category && params.category !== 'All') query.append('category', params.category);
    if (params?.status && params.status !== 'all') query.append('status', params.status);
    if (params?.search) query.append('search', params.search);

    const res = await fetch(`${API_BASE_URL}/donations?${query.toString()}`);
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const data = await res.json();
    return data.map(transformBackendDonation);
  },

  // 2. Get donation by ID
  async getDonationById(id: string): Promise<FoodDonation> {
    const res = await fetch(`${API_BASE_URL}/donations/${id}`);
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const data = await res.json();
    return transformBackendDonation(data);
  },

  // 3. Create donation
  async createDonation(payload: any): Promise<FoodDonation> {
    const body = {
      food_name: payload.foodName,
      category: payload.category,
      quantity: Number(payload.quantity),
      unit: payload.unit,
      description: payload.description || '',
      food_type: 'Prepared',
      storage_information: payload.storageDetails || '',
      temperature_requirement: payload.temperatureRequirement || 'ambient',
      pickup_location: payload.location?.address || payload.pickupLocation,
      pickup_area: payload.location?.area || payload.pickupArea || 'Downtown',
      distance_miles: payload.location?.distanceMiles || 1.8,
      pickup_deadline: payload.pickupDeadline,
      donor_id: payload.donorId || 'user-donor-01',
      donor_name: payload.donorName || "L'Atelier Culinary & Banquet Group",
      donor_type: payload.donorType || 'Commercial Kitchen',
      image_url: payload.imageUrl
    };

    const res = await fetch(`${API_BASE_URL}/donations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (!res.ok) throw new Error(`Failed to create donation (${res.status})`);
    const data = await res.json();
    return transformBackendDonation(data);
  },

  // 4. Accept donation (NGO workflow)
  async acceptDonation(donationId: string, ngoId: string = 'NGO-102'): Promise<FoodDonation> {
    const res = await fetch(`${API_BASE_URL}/donations/${donationId}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ngo_id: ngoId })
    });
    if (!res.ok) throw new Error(`Failed to accept donation (${res.status})`);
    const data = await res.json();
    return transformBackendDonation(data);
  },

  // 5. Update pickup status (workflow advancement)
  async updateStatus(donationId: string, status: RescueStatus): Promise<FoodDonation> {
    const res = await fetch(`${API_BASE_URL}/donations/${donationId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    if (!res.ok) throw new Error(`Failed to update status (${res.status})`);
    const data = await res.json();
    return transformBackendDonation(data);
  },

  // 5b. Schedule pickup specifically
  async schedulePickup(donationId: string, pickupTime: string, fleetAssigned?: string): Promise<FoodDonation> {
    const res = await fetch(`${API_BASE_URL}/donations/${donationId}/schedule-pickup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        pickup_time: pickupTime,
        fleet_assigned: fleetAssigned || 'Transit Van #04 (Refrigerated)'
      })
    });
    if (!res.ok) throw new Error(`Failed to schedule pickup (${res.status})`);
    const data = await res.json();
    return transformBackendDonation(data);
  },

  // 5c. Complete rescue specifically
  async completeRescue(donationId: string): Promise<FoodDonation> {
    const res = await fetch(`${API_BASE_URL}/donations/${donationId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    if (!res.ok) throw new Error(`Failed to complete rescue (${res.status})`);
    const data = await res.json();
    return transformBackendDonation(data);
  },

  // 6. Get NGOs
  async getNgos(): Promise<any[]> {
    const res = await fetch(`${API_BASE_URL}/ngos`);
    if (!res.ok) throw new Error(`Failed to fetch NGOs (${res.status})`);
    return await res.json();
  },

  // 7. Get Dashboard Statistics
  async getDashboardStats(): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/statistics/dashboard`);
    if (!res.ok) throw new Error(`Failed to fetch dashboard stats (${res.status})`);
    return await res.json();
  },

  // 8. Get Impact Statistics
  async getImpactStats(): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/statistics/impact`);
    if (!res.ok) throw new Error(`Failed to fetch impact stats (${res.status})`);
    return await res.json();
  },

  // 9. Get AI Urgency Analysis
  async getAiAnalysis(donationId: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/donations/${donationId}/ai-analysis`);
    if (!res.ok) throw new Error(`Failed to fetch AI analysis (${res.status})`);
    return await res.json();
  },

  // 10. Get NGO Matching Recommendations
  async getMatchingNgos(donationId: string): Promise<any[]> {
    const res = await fetch(`${API_BASE_URL}/donations/${donationId}/match-ngos`);
    if (!res.ok) throw new Error(`Failed to fetch NGO matches (${res.status})`);
    return await res.json();
  }
};

