import { describe, expect, it } from 'vitest';
import { nextStep } from './NextStepGuide';
import type { Donation } from '../types';

const base = { id: 'DON-1', status: 'available', claimed_by_ngo: null, matched_ngo: null } as unknown as Donation;

describe('nextStep guidance', () => {
  it('tells each role what to do', () => {
    expect(nextStep(base, 'ngo', false, false)?.title).toMatch(/collect this in time/);
    expect(nextStep(base, 'donor', true, false)?.body).toMatch(/Offer/);
    const offered = { ...base, status: 'matched', matched_ngo: { id: 'NGO-1', name: 'City Bread', matched_at: '' } } as Donation;
    expect(nextStep(offered, 'ngo', false, false, 'NGO-1')?.title).toBe('This donation was offered to you');
    expect(nextStep(offered, 'donor', true, false)?.title).toBe('Waiting for City Bread to answer');
    const scheduled = { ...base, status: 'pickup_scheduled' } as Donation;
    expect(nextStep(scheduled, 'ngo', false, true)?.body).toMatch(/Record pickup/);
  });
});
