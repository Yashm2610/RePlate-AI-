import type {
  DashboardStats,
  Donation,
  DonationInput,
  AppNotification,
  FoodSafetyCheck,
  ImpactStats,
  NGO,
  NGOMatch,
  PickupInspection,
  RescueStatus,
  StatusEvent,
  UrgencyAnalysis,
  UserRole,
  VerificationStatus
} from '../types';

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

export async function validAccessToken(): Promise<string | null> {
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

// ---------------------------------------------------------------------------
// Data API. Responses are returned exactly as the backend sends them.
// ---------------------------------------------------------------------------
async function request<T>(path: string, init: RequestInit = {}, fallback = 'Request failed'): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const res = await apiFetch(`${API_BASE_URL}${path}`, { ...init, headers });
  if (!res.ok) throw await apiError(res, fallback);
  return (res.status === 204 ? null : await res.json()) as T;
}

function qs(params: Record<string, string | number | undefined | null>): string {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== 'all') q.append(k, String(v));
  });
  const str = q.toString();
  return str ? `?${str}` : '';
}

export interface DonationFilters {
  category?: string;
  status?: string;
  urgency?: string;
  search?: string;
  donor_id?: string;
  ngo_id?: string;
  limit?: number;
}

/** WebSocket endpoint derived from the API base (http→ws, https→wss). */
export const REALTIME_URL = `${API_BASE_URL.replace(/^http/, 'ws')}/ws`;

export interface ParsedField { value: string | number; evidence: string; note?: string }
export interface ParsedDonation {
  source: 'rules';
  method: string;
  fields: Record<string, ParsedField>;
  missing: string[];
  warnings: string[];
}

export interface AnalyticsRow { name: string; posted: number; delivered: number; failed: number; cancelled: number; open: number }
export interface AdminAnalytics {
  window: { days: number; start: string; end: string };
  totals: { posted: number; delivered: number; expired: number; rejected: number; cancelled: number; open: number; success_rate: number | null };
  timing: { median_minutes_to_accept: number | null; median_minutes_accept_to_delivered: number | null; samples: { accepted: number; delivered: number } };
  impact: {
    delivered: { rescues: number; food_kg: number; meals: number; co2e_kg: number; basis: string };
    reported_recipients: { people: number; deliveries_reporting: number; deliveries_total: number; basis: string };
    pipeline_estimate: { meals: number; basis: string };
  };
  daily: { date: string; posted: number; delivered: number; failed: number }[];
  by_category: AnalyticsRow[];
  by_area: AnalyticsRow[];
}
export interface ForecastResult {
  status: 'ok' | 'insufficient_data';
  message?: string;
  days_of_history: number;
  donations_in_history?: number;
  backtest?: { days: number; mean_absolute_error: number | null };
  forecast?: { date: string; expected_donations: number | null }[];
}
export interface AnomalyFlag { donation_id: string; food_name: string; status: string; rule: string; detail: string }

export const api = {
  baseUrl: API_BASE_URL,

  listNotifications: (unreadOnly = false) =>
    request<{ items: AppNotification[]; unread_count: number }>(`/notifications${qs({ unread_only: unreadOnly ? 'true' : undefined, limit: 30 })}`),
  markNotificationRead: (id: string) =>
    request<AppNotification>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }, 'Could not update notification'),
  adminAnalytics: (days: number) => request<AdminAnalytics>(`/admin/analytics?days=${days}`),
  forecast: () => request<ForecastResult>('/ai/forecast'),
  anomalies: () => request<{ flags: AnomalyFlag[] }>('/ai/anomalies'),
  parseDonation: (text: string) =>
    request<ParsedDonation>('/ai/parse-donation', { method: 'POST', body: JSON.stringify({ text }) }, 'Could not read that'),
  uploadImage: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<{ id: string; url: string; content_type: string; size_bytes: number }>('/uploads/images', { method: 'POST', body: form }, 'Upload failed');
  },
  markAllNotificationsRead: () =>
    request<{ updated: number }>('/notifications/read-all', { method: 'POST' }, 'Could not update notifications'),


  health: () => request<{ status: string; database: string }>('/health'),

  listDonations: (filters: DonationFilters = {}) =>
    request<Donation[]>(`/donations${qs({ ...filters })}`, {}, 'Could not load donations'),
  getDonation: (id: string) => request<Donation>(`/donations/${encodeURIComponent(id)}`, {}, 'Could not load donation'),
  createDonation: (input: DonationInput) =>
    request<Donation>('/donations', { method: 'POST', body: JSON.stringify(input) }, 'Could not publish donation'),
  updateDonation: (id: string, changes: Partial<DonationInput>) =>
    request<Donation>(`/donations/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(changes) }, 'Could not update donation'),
  cancelDonation: (id: string) =>
    request<{ message: string }>(`/donations/${encodeURIComponent(id)}`, { method: 'DELETE' }, 'Could not cancel donation'),
  acceptDonation: (id: string, ngoId?: string) =>
    request<Donation>(`/donations/${encodeURIComponent(id)}/accept`, {
      method: 'POST',
      body: JSON.stringify(ngoId ? { ngo_id: ngoId } : {})
    }, 'Could not accept donation'),
  schedulePickup: (id: string, pickupTime: string, fleetAssigned?: string) =>
    request<Donation>(`/donations/${encodeURIComponent(id)}/schedule-pickup`, {
      method: 'POST',
      body: JSON.stringify({ pickup_time: pickupTime, ...(fleetAssigned ? { fleet_assigned: fleetAssigned } : {}) })
    }, 'Could not schedule pickup'),
  updateStatus: (id: string, status: RescueStatus) =>
    request<Donation>(`/donations/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    }, 'Could not update status'),
  getAnalysis: (id: string) => request<UrgencyAnalysis>(`/donations/${encodeURIComponent(id)}/ai-analysis`),
  getMatches: (id: string) => request<NGOMatch[]>(`/donations/${encodeURIComponent(id)}/match-ngos`),
  offerDonation: (id: string, ngoId: string) =>
    request<Donation>(`/donations/${encodeURIComponent(id)}/offer`, { method: 'POST', body: JSON.stringify({ ngo_id: ngoId }) }, 'Could not offer donation'),
  declineOffer: (id: string, reason = '') =>
    request<Donation>(`/donations/${encodeURIComponent(id)}/decline`, { method: 'POST', body: JSON.stringify({ reason }) }, 'Could not decline'),
  recordPickup: (id: string, inspection: PickupInspection) =>
    request<Donation>(`/donations/${encodeURIComponent(id)}/pickup`, { method: 'POST', body: JSON.stringify(inspection) }, 'Could not record pickup'),
  confirmDelivery: (id: string, recipientsServed: number | null, notes: string) =>
    request<Donation>(`/donations/${encodeURIComponent(id)}/deliver`, {
      method: 'POST',
      body: JSON.stringify({ recipients_served: recipientsServed, notes })
    }, 'Could not confirm delivery'),
  getSafetyChecks: (id: string) => request<FoodSafetyCheck[]>(`/donations/${encodeURIComponent(id)}/safety-checks`),
  getHistory: (id: string) => request<StatusEvent[]>(`/donations/${encodeURIComponent(id)}/history`),

  listNgos: () => request<NGO[]>('/ngos', {}, 'Could not load NGOs'),
  getNgo: (id: string) => request<NGO>(`/ngos/${encodeURIComponent(id)}`),
  updateNgo: (id: string, changes: Partial<Pick<NGO, 'contact_person' | 'phone' | 'availability' | 'active_drivers' | 'refrigerated_fleet' | 'daily_quota_meals' | 'fleet_assigned'>>) =>
    request<NGO>(`/ngos/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(changes) }, 'Could not update NGO'),

  dashboardStats: () => request<DashboardStats>('/statistics/dashboard'),
  impactStats: () => request<ImpactStats>('/statistics/impact'),

  setNgoVerification: (id: string, status: VerificationStatus) =>
    request<NGO>(`/admin/ngos/${encodeURIComponent(id)}/verification`, {
      method: 'PATCH',
      body: JSON.stringify({ verification_status: status })
    }, 'Could not update verification'),
  runExpirySweep: () =>
    request<{ expired_count: number; donation_ids: string[] }>('/admin/expiry/run', { method: 'POST' }, 'Expiry sweep failed')
};
