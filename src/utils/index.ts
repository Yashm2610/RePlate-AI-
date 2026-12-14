import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { RescueStatus, TemperatureRequirement, UrgencyLevel } from '../types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

/** "in 2h 15m", "35m left", "expired 3h ago". Uses the server deadline, never a guess. */
export function formatTimeLeft(isoDeadline: string, now = Date.now()): { text: string; isPast: boolean; minutes: number } {
  const minutes = Math.round((new Date(isoDeadline).getTime() - now) / 60_000);
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const span = h >= 48 ? `${Math.round(h / 24)}d` : h > 0 ? `${h}h ${m}m` : `${m}m`;
  if (minutes < 0) return { text: `Deadline passed ${span} ago`, isPast: true, minutes };
  return { text: `${span} left`, isPast: false, minutes };
}

export function formatRelative(iso: string, now = Date.now()): string {
  const diffMin = Math.round((new Date(iso).getTime() - now) / 60_000);
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, 'minute');
  const diffH = Math.round(diffMin / 60);
  if (Math.abs(diffH) < 48) return rtf.format(diffH, 'hour');
  return rtf.format(Math.round(diffH / 24), 'day');
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function formatNumber(n: number, maxFractionDigits = 0): string {
  return n.toLocaleString(undefined, { maximumFractionDigits: maxFractionDigits });
}

/** Value for <input type="datetime-local"> in the user's local time zone. */
export function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Local datetime-local value -> UTC ISO string with offset, as the API expects. */
export function localInputToIso(value: string): string {
  return new Date(value).toISOString();
}

export const STATUS_META: Record<RescueStatus, { label: string; tone: Tone; description: string }> = {
  available: { label: 'Available', tone: 'brand', description: 'Waiting for an NGO to accept' },
  accepted: { label: 'Accepted', tone: 'info', description: 'An NGO has claimed this donation' },
  pickup_scheduled: { label: 'Pickup scheduled', tone: 'info', description: 'Collection time confirmed' },
  collected: { label: 'Collected', tone: 'info', description: 'Food picked up, on the way to distribution' },
  completed: { label: 'Completed', tone: 'success', description: 'Rescue delivered and recorded' },
  cancelled: { label: 'Cancelled', tone: 'neutral', description: 'Withdrawn by the donor or an admin' },
  expired: { label: 'Expired', tone: 'danger', description: 'Pickup deadline passed before collection' }
};

export const URGENCY_META: Record<UrgencyLevel, { label: string; tone: Tone }> = {
  critical: { label: 'Critical', tone: 'danger' },
  high: { label: 'High', tone: 'warning' },
  medium: { label: 'Medium', tone: 'info' },
  low: { label: 'Low', tone: 'neutral' }
};

export const TEMPERATURE_LABEL: Record<TemperatureRequirement, string> = {
  ambient: 'Room temperature',
  chilled: 'Chilled (0–5 °C)',
  frozen: 'Frozen (≤ −18 °C)',
  'hot-holding': 'Hot-held'
};

export type Tone = 'neutral' | 'brand' | 'info' | 'success' | 'warning' | 'danger';

export const WORKFLOW: RescueStatus[] = ['available', 'accepted', 'pickup_scheduled', 'collected', 'completed'];
