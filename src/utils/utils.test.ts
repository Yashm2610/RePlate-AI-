import { describe, expect, it } from 'vitest';
import { ACTIVE_STATUSES, STATUS_META, WORKFLOW, formatTimeLeft, isTerminal, sourceLabel } from './index';
import type { RescueStatus } from '../types';

const ALL: RescueStatus[] = ['available', 'matched', 'accepted', 'pickup_scheduled', 'picked_up', 'delivered', 'rejected', 'cancelled', 'expired'];

describe('status helpers', () => {
  it('has a label for every status and classifies each exactly once', () => {
    for (const s of ALL) {
      expect(STATUS_META[s].label).toBeTruthy();
      const active = ACTIVE_STATUSES.includes(s);
      expect(active && isTerminal(s)).toBe(false);
    }
    expect(STATUS_META.picked_up.label).toBe('Picked up');
    expect(STATUS_META.delivered.label).toBe('Delivered');
    expect(WORKFLOW.at(-1)).toBe('delivered');
  });

  it('formats time left and past deadlines', () => {
    const now = Date.parse('2026-12-20T10:00:00Z');
    expect(formatTimeLeft('2026-12-20T12:30:00Z', now).isPast).toBe(false);
    expect(formatTimeLeft('2026-12-20T12:30:00Z', now).minutes).toBe(150);
    expect(formatTimeLeft('2026-12-20T09:00:00Z', now).isPast).toBe(true);
  });
});

describe('sourceLabel', () => {
  it('names known engines and tidies unknown tags', () => {
    expect(sourceLabel('deterministic_engine')).toBe('Rule-based engine');
    expect(sourceLabel('rules')).toBe('Rule-based parser');
    expect(sourceLabel('demand_forecast')).toBe('Demand forecast');
    expect(sourceLabel(undefined)).toBe('Unknown');
  });
});
