import { describe, expect, it } from 'vitest';
import { orderCandidateIds } from './booking.js';

const candidates = ['ana', 'bea', 'carla'];
const at = (stylistId: string, start: string, end: string) => ({
  stylistId,
  startsAt: new Date(start),
  endsAt: new Date(end),
});

describe('orderCandidateIds', () => {
  it('balances by appointment count while preserving ties', () => {
    const bookings = [
      at('ana', '2026-09-01T08:00:00Z', '2026-09-01T08:30:00Z'),
      at('ana', '2026-09-01T09:00:00Z', '2026-09-01T09:30:00Z'),
      at('bea', '2026-09-01T10:00:00Z', '2026-09-01T10:30:00Z'),
    ];
    expect(orderCandidateIds('balanced', candidates, bookings)).toEqual(['carla', 'bea', 'ana']);
  });

  it('balances by occupied minutes rather than appointment count', () => {
    const bookings = [
      at('ana', '2026-09-01T08:00:00Z', '2026-09-01T08:30:00Z'),
      at('bea', '2026-09-01T09:00:00Z', '2026-09-01T11:00:00Z'),
    ];
    expect(orderCandidateIds('least_busy', candidates, bookings)).toEqual(['carla', 'ana', 'bea']);
  });

  it('rotates to the professional after the last assigned one', () => {
    expect(orderCandidateIds('round_robin', candidates, [], 'bea')).toEqual([
      'carla',
      'ana',
      'bea',
    ]);
  });

  it('keeps the configured team order for manual priority', () => {
    expect(orderCandidateIds('manual', candidates, [])).toEqual(candidates);
  });
});
