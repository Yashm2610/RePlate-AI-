import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { RescueStatus } from '../types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTimeLeft(isoDeadline: string): { text: string; isPast: boolean; minutes: number } {
  const diffMs = new Date(isoDeadline).getTime() - Date.now();
  if (diffMs <= 0) return { text: 'Expired', isPast: true, minutes: 0 };
  
  const totalMinutes = Math.floor(diffMs / (60 * 1000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  
  if (hours === 0) {
    return { text: `${mins}m left`, isPast: false, minutes: totalMinutes };
  }
  return { text: `${hours}h ${mins}m left`, isPast: false, minutes: totalMinutes };
}

export function getUrgencyBadgeColor(urgency: 'low' | 'medium' | 'high' | 'critical') {
  switch (urgency) {
    case 'critical':
      return 'bg-amber-100 text-amber-900 border-amber-300 ring-1 ring-amber-400/30';
    case 'high':
      return 'bg-orange-50 text-orange-800 border-orange-200';
    case 'medium':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'low':
      return 'bg-warm-100 text-forest-800 border-warm-200';
  }
}

export function getStatusBadge(status: RescueStatus | string) {
  switch (status) {
    case 'available':
      return { label: 'Available', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'accepted':
      return { label: 'Accepted', color: 'bg-blue-50 text-blue-700 border-blue-200' };
    case 'pickup_scheduled':
      return { label: 'Pickup Scheduled', color: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'collected':
      return { label: 'Collected', color: 'bg-purple-50 text-purple-700 border-purple-200' };
    case 'completed':
      return { label: 'Completed', color: 'bg-forest-100 text-forest-800 border-forest-300' };
    default:
      return { label: status.replace('_', ' '), color: 'bg-gray-100 text-gray-700 border-gray-200' };
  }
}
