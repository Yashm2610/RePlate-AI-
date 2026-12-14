import { FoodCategory, FoodDonation, RescueStatus, UserRole } from '../types';

// Centralized API Base URL supporting both Vite environment variable and fallback to deployed Render backend
const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 
  (import.meta.env.MODE === 'production' 
    ? 'https://replate-ai-backend.onrender.com/api' 
    : 'http://127.0.0.1:8000/api')
).replace(/\/+$/, '');

// ---------------------------------------------------------------------------
// Authentication: the backend requires a bearer token for every write.
// In demo mode the role switcher signs in as the seeded account for that role.
// ---------------------------------------------------------------------------
const TOKEN_STORAGE_KEY = 'replate_ai_session_v1';

interface StoredSession {
  token: string;
  role: UserRole;
  expiresAt: number;
}

function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    const session = raw ? (JSON.parse(raw) as StoredSession) : null;
    return session && session.expiresAt > Date.now() + 60_000 ? session : null;
  } catch {
    return null;
  }
}

function saveSession(session: StoredSession | null) {
  try {
    if (session) localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    /* storage unavailable: token stays in memory only */
  }
}

async function apiError(res: Response, fallback: string): Promise<Error> {
  try {
    const body = await res.json();
    if (typeof body?.detail === 'string') return new Error(body.detail);
    if (Array.isArray(body?.detail) && body.detail[0]?.msg) return new Error(body.detail[0].msg);
  } catch {
    /* non-JSON body */
  }
  return new Error(`${fallback} (${res.status})`);
}

async function demoLogin(role: UserRole): Promise<StoredSession> {
  const res = await apiFetch(`${API_BASE_URL}/auth/demo-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role })
  });
  if (!res.ok) throw await apiError(res, 'Demo sign-in failed');
  const data = await res.json();
  const session = { token: data.access_token, role, expiresAt: Date.now() + data.expires_in * 1000 };
  saveSession(session);
  return session;
}

async function apiFetch(url: string, init: RequestInit = {}, retry = true): Promise<Response> {
  const session = loadSession();
  const headers = new Headers(init.headers);
  if (session) headers.set('Authorization', `Bearer ${session.token}`);
  const res = await fetch(url, { ...init, headers });
  // Token expired or backend restarted with a new secret: sign in again once.
  if (res.status === 401 && retry) {
    const role = session?.role ?? (localStorage.getItem('replate_ai_role_v1') as UserRole | null);
    if (role) {
      try {
        await demoLogin(role);
        return apiFetch(url, init, false);
      } catch {
        /* fall through with the original 401 */
      }
    }
  }
  return res;
}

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
  // Auth (demo role switcher)
  async ensureDemoSession(role: UserRole): Promise<void> {
    const session = loadSession();
    if (!session || session.role !== role) await demoLogin(role);
  },
  async switchDemoRole(role: UserRole): Promise<void> {
    await demoLogin(role);
  },

  // 1. Get all donations
  async getDonations(params?: { category?: string; status?: string; search?: string }): Promise<FoodDonation[]> {
    const query = new URLSearchParams();
    if (params?.category && params.category !== 'All') query.append('category', params.category);
    if (params?.status && params.status !== 'all') query.append('status', params.status);
    if (params?.search) query.append('search', params.search);

    const res = await apiFetch(`${API_BASE_URL}/donations?${query.toString()}`);
    if (!res.ok) throw await apiError(res, 'Request failed');
    const data = await res.json();
    return data.map(transformBackendDonation);
  },

  // 2. Get donation by ID
  async getDonationById(id: string): Promise<FoodDonation> {
    const res = await apiFetch(`${API_BASE_URL}/donations/${id}`);
    if (!res.ok) throw await apiError(res, 'Request failed');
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

    const res = await apiFetch(`${API_BASE_URL}/donations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (!res.ok) throw await apiError(res, 'Failed to create donation');
    const data = await res.json();
    return transformBackendDonation(data);
  },

  // 4. Accept donation (NGO workflow)
  async acceptDonation(donationId: string, ngoId: string = 'NGO-102'): Promise<FoodDonation> {
    const res = await apiFetch(`${API_BASE_URL}/donations/${donationId}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ngo_id: ngoId })
    });
    if (!res.ok) throw await apiError(res, 'Failed to accept donation');
    const data = await res.json();
    return transformBackendDonation(data);
  },

  // 5. Update pickup status (workflow advancement)
  async updateStatus(donationId: string, status: RescueStatus): Promise<FoodDonation> {
    const res = await apiFetch(`${API_BASE_URL}/donations/${donationId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    if (!res.ok) throw await apiError(res, 'Failed to update status');
    const data = await res.json();
    return transformBackendDonation(data);
  },

  // 5b. Schedule pickup specifically
  async schedulePickup(donationId: string, pickupTime: string, fleetAssigned?: string): Promise<FoodDonation> {
    const res = await apiFetch(`${API_BASE_URL}/donations/${donationId}/schedule-pickup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        pickup_time: pickupTime,
        fleet_assigned: fleetAssigned || 'Transit Van #04 (Refrigerated)'
      })
    });
    if (!res.ok) throw await apiError(res, 'Failed to schedule pickup');
    const data = await res.json();
    return transformBackendDonation(data);
  },

  // 5c. Complete rescue specifically
  async completeRescue(donationId: string): Promise<FoodDonation> {
    const res = await apiFetch(`${API_BASE_URL}/donations/${donationId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    if (!res.ok) throw await apiError(res, 'Failed to complete rescue');
    const data = await res.json();
    return transformBackendDonation(data);
  },

  // 6. Get NGOs
  async getNgos(): Promise<any[]> {
    const res = await apiFetch(`${API_BASE_URL}/ngos`);
    if (!res.ok) throw await apiError(res, 'Failed to fetch NGOs');
    return await res.json();
  },

  // 7. Get Dashboard Statistics
  async getDashboardStats(): Promise<any> {
    const res = await apiFetch(`${API_BASE_URL}/statistics/dashboard`);
    if (!res.ok) throw await apiError(res, 'Failed to fetch dashboard stats');
    return await res.json();
  },

  // 8. Get Impact Statistics
  async getImpactStats(): Promise<any> {
    const res = await apiFetch(`${API_BASE_URL}/statistics/impact`);
    if (!res.ok) throw await apiError(res, 'Failed to fetch impact stats');
    return await res.json();
  },

  // 9. Get AI Urgency Analysis
  async getAiAnalysis(donationId: string): Promise<any> {
    const res = await apiFetch(`${API_BASE_URL}/donations/${donationId}/ai-analysis`);
    if (!res.ok) throw await apiError(res, 'Failed to fetch AI analysis');
    return await res.json();
  },

  // 10. Get NGO Matching Recommendations
  async getMatchingNgos(donationId: string): Promise<any[]> {
    const res = await apiFetch(`${API_BASE_URL}/donations/${donationId}/match-ngos`);
    if (!res.ok) throw await apiError(res, 'Failed to fetch NGO matches');
    return await res.json();
  }
};

