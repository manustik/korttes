import { describe, expect, it } from 'vitest';
import { availableRewards } from './loyalty.js';

describe('availableRewards', () => {
  it('carries progress left over after a redemption', () => {
    expect(availableRewards(12, 5, 1)).toBe(1);
  });

  it('supports more than one earned reward', () => {
    expect(availableRewards(15, 5, 0)).toBe(3);
  });

  it('never returns a negative or divides by an invalid threshold', () => {
    expect(availableRewards(4, 5, 2)).toBe(0);
    expect(availableRewards(10, 0, 0)).toBe(0);
  });
});
