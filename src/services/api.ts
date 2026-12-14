import { FoodCategory, FoodDonation, RescueStatus, UserRole } from '../types';

// Centralized API Base URL supporting both Vite environment variable and fallback to deployed Render backend
const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 
  (import.meta.env.MODE === 'production' 
    ? 'https://replate-ai-backend.onrender.com/api' 
    : 'http://127.0.0.1:8000/api')
).replace(/\/+$/, '');

// ---------------------------------------------------------------------------
// Authentication & session management
//
// The backend issues a short-lived access token (JWT, ~15 min) and an opaque
// refresh token that rotates on every use. Both are kept in localStorage so a
// session survives reloads; this trades some XSS exposure for working across
// the separate frontend/backend origins (cross-site cookies are blocked by
// modern browsers). Rotation + reuse detection on the server limit the damage
// of a leaked refresh token, and "sign out everywhere" revokes all of them.
// ---------------------------------------------------------------------------
const SESSION_STORAGE_KEY = 'replate_ai_session_v2';
const LEGACY_SESSION_KEY = 'replate_ai_session_v1';
const REFRESH_MARGIN_MS = 30_000;

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  organization: string;
  ngo_id: string | null;
  email_verified: boolean;
  created_at: string;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: number;
  user: AuthUser;
  /** Signed in through the demo role switcher (DEMO_MODE backends only). */
  demo: boolean;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  retryAfter?: number;
  constructor(message: string, status: number, code?: string, retryAfter?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

type SessionListener = (session: Session | null, reason?: 'expired' | 'signed-out' | 'signed-in' | 'refreshed') => void;
const listeners = new Set<SessionListener>();
let currentSession: Session | null = readStoredSession();
let refreshInFlight: Promise<Session | null> | null = null;

function readStoredSession(): Session | null {
  try {
    localStorage.removeItem(LEGACY_SESSION_KEY); // pre-refresh-token format
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Session) : null;
    return parsed?.refreshToken && parsed.user ? parsed : null;
  } catch {
    return null;
  }
}

function setSession(session: Session | null, reason?: Parameters<SessionListener>[1]) {
  currentSession = session;
  try {
    if (session) localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    /* storage unavailable: session stays in memory only */
  }
  listeners.forEach((fn) => fn(session, reason));
}

// Keep tabs in sync: signing out in one tab signs out the others.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== SESSION_STORAGE_KEY) return;
    currentSession = readStoredSession();
    listeners.forEach((fn) => fn(currentSession, currentSession ? 'refreshed' : 'signed-out'));
  });
}

export function getSession(): Session | null {
  return currentSession;
}

export function onSessionChange(fn: SessionListener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

async function apiError(res: Response, fallback: string): Promise<ApiError> {
  let message = `${fallback} (${res.status})`;
  let code: string | undefined;
  try {
    const body = await res.json();
    code = typeof body?.code === 'string' ? body.code : undefined;
    if (typeof body?.detail === 'string') message = body.detail;
    else if (Array.isArray(body?.detail) && body.detail[0]?.msg) {
      const loc = body.detail[0].loc?.slice(1).join('.');
      message = loc ? `${loc}: ${body.detail[0].msg}` : body.detail[0].msg;
    }
  } catch {
    /* non-JSON body */
  }
  if (res.status === 0 || res.status >= 500) message = message || 'Server unavailable. Please try again.';
  const retry = Number(res.headers.get('Retry-After')) || undefined;
  return new ApiError(message, res.status, code, retry);
}

function sessionFromTokens(data: any, demo: boolean): Session {
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    accessExpiresAt: Date.now() + data.expires_in * 1000,
    user: data.user,
    demo
  };
}

async function postJson(path: string, body: unknown, fallback: string): Promise<any> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  } catch {
    throw new ApiError('Cannot reach the RePlate server. Check your connection and try again.', 0, 'network_error');
  }
  if (!res.ok) throw await apiError(res, fallback);
  return res.status === 204 ? null : res.json();
}

/** Exchange the refresh token for a new pair. Concurrent callers share one request. */
async function refreshSession(): Promise<Session | null> {
  if (refreshInFlight) return refreshInFlight;
  const session = currentSession;
  if (!session) return null;
  refreshInFlight = (async () => {
    try {
      const data = await postJson('/auth/refresh', { refresh_token: session.refreshToken }, 'Session refresh failed');
      const next = sessionFromTokens(data, session.demo);
      setSession(next, 'refreshed');
      return next;
    } catch (err) {
      // Network failure: keep the session and let the caller surface the error.
      if (err instanceof ApiError && err.status === 0) throw err;
      setSession(null, 'expired');
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

async function validAccessToken(): Promise<string | null> {
  if (!currentSession) return null;
  if (currentSession.accessExpiresAt - Date.now() > REFRESH_MARGIN_MS) return currentSession.accessToken;
  return (await refreshSession())?.accessToken ?? null;
}

async function apiFetch(url: string, init: RequestInit = {}, retry = true): Promise<Response> {
  const token = await validAccessToken();
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers });
  } catch {
    throw new ApiError('Cannot reach the RePlate server. Check your connection and try again.', 0, 'network_error');
  }
  // Access token rejected (revoked, backend secret rotated): refresh once and retry.
  if (res.status === 401 && retry && currentSession) {
    const refreshed = await refreshSession();
    if (refreshed) return apiFetch(url, init, false);
  }
  return res;
}

export const auth = {
  async login(email: string, password: string): Promise<Session> {
    const session = sessionFromTokens(await postJson('/auth/login', { email, password }, 'Sign-in failed'), false);
    setSession(session, 'signed-in');
    return session;
  },
  async register(payload: {
    name: string;
    email: string;
    password: string;
    role: 'donor' | 'ngo';
    organization: string;
    ngo?: Record<string, unknown>;
  }): Promise<Session> {
    const session = sessionFromTokens(await postJson('/auth/register', payload, 'Registration failed'), false);
    setSession(session, 'signed-in');
    return session;
  },
  async demoLogin(role: UserRole): Promise<Session> {
    const session = sessionFromTokens(await postJson('/auth/demo-login', { role }, 'Demo sign-in failed'), true);
    setSession(session, 'signed-in');
    return session;
  },
  async logout(): Promise<void> {
    const session = currentSession;
    setSession(null, 'signed-out');
    if (session) {
      // Best effort: the local session is already gone even if the server is unreachable.
      await postJson('/auth/logout', { refresh_token: session.refreshToken }, 'Sign-out failed').catch(() => undefined);
    }
  },
  async logoutEverywhere(): Promise<void> {
    const res = await apiFetch(`${API_BASE_URL}/auth/logout-all`, { method: 'POST' });
    if (!res.ok && res.status !== 401) throw await apiError(res, 'Sign-out failed');
    setSession(null, 'signed-out');
  },
  async me(): Promise<AuthUser> {
    const res = await apiFetch(`${API_BASE_URL}/auth/me`);
    if (!res.ok) throw await apiError(res, 'Could not load your account');
    const user = (await res.json()) as AuthUser;
    if (currentSession) setSession({ ...currentSession, user }, 'refreshed');
    return user;
  },
  async verifyEmail(token: string): Promise<AuthUser> {
    const user = (await postJson('/auth/verify-email', { token }, 'Verification failed')) as AuthUser;
    if (currentSession && currentSession.user.id === user.id) setSession({ ...currentSession, user }, 'refreshed');
    return user;
  },
  async resendVerification(): Promise<string> {
    const res = await apiFetch(`${API_BASE_URL}/auth/resend-verification`, { method: 'POST' });
    if (!res.ok) throw await apiError(res, 'Could not send verification email');
    return (await res.json()).message;
  },
  async requestPasswordReset(email: string): Promise<string> {
    return (await postJson('/auth/password-reset/request', { email }, 'Request failed')).message;
  },
  async confirmPasswordReset(token: string, newPassword: string): Promise<string> {
    return (await postJson('/auth/password-reset/confirm', { token, new_password: newPassword }, 'Reset failed')).message;
  }
};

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

