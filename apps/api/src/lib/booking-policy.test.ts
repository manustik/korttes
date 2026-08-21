import { describe, expect, it } from 'vitest';
import { customerModificationPolicy } from './booking-policy.js';

describe('customerModificationPolicy', () => {
  const startsAt = new Date('2026-08-22T12:00:00.000Z');

  it('uses the salon notice when the stylist has no override', () => {
    const policy = customerModificationPolicy(
      { minCancellationHours: 2 },
      { minCancellationHours: null },
      startsAt,
      new Date('2026-08-22T09:59:00.000Z'),
    );
    expect(policy.minCancellationHours).toBe(2);
    expect(policy.deadline.toISOString()).toBe('2026-08-22T10:00:00.000Z');
    expect(policy.allowed).toBe(true);
  });

  it('uses the professional override and closes after the deadline', () => {
    const policy = customerModificationPolicy(
      { minCancellationHours: 2 },
      { minCancellationHours: 24 },
      startsAt,
      new Date('2026-08-21T12:00:01.000Z'),
    );
    expect(policy.minCancellationHours).toBe(24);
    expect(policy.allowed).toBe(false);
  });
});
