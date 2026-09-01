import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  findCode: vi.fn(),
  findRedemption: vi.fn(),
  insertReturning: vi.fn(),
  updateWhere: vi.fn(),
}));

vi.mock('@korttes/db', () => {
  const table = new Proxy({}, { get: (_target, property) => String(property) });
  const transaction = async (callback: (tx: unknown) => unknown) =>
    callback({
      insert: () => ({
        values: () => ({
          onConflictDoNothing: () => ({ returning: mocks.insertReturning }),
        }),
      }),
      update: () => ({ set: () => ({ where: mocks.updateWhere }) }),
    });
  return {
    discountCodeRedemptions: table,
    discountCodes: table,
    getDb: () => ({
      query: {
        discountCodes: { findFirst: mocks.findCode },
        discountCodeRedemptions: { findFirst: mocks.findRedemption },
      },
      transaction,
    }),
  };
});

vi.mock('drizzle-orm', () => ({
  and: (...conditions: unknown[]) => conditions,
  eq: (column: unknown, value: unknown) => ({ column, value }),
  gt: (column: unknown, value: unknown) => ({ column, value }),
  isNull: (column: unknown) => ({ column, isNull: true }),
  or: (...conditions: unknown[]) => conditions,
  sql: (parts: TemplateStringsArray) => parts.join(''),
}));

import { loadRedeemableDiscount, recordDiscountRedemption } from './discounts.js';

const discount = {
  id: 'discount-1',
  code: 'BIENVENIDA',
  kind: 'percent' as const,
  value: 100,
  durationMonths: 1,
  maxRedemptions: null,
  timesRedeemed: 12,
  expiresAt: null,
  isActive: true,
  createdAt: new Date(),
};

describe('discount account limits', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findCode.mockResolvedValue(discount);
    mocks.findRedemption.mockResolvedValue(null);
    mocks.updateWhere.mockResolvedValue(undefined);
  });

  it('accepts an unlimited code when this account has not redeemed it', async () => {
    await expect(loadRedeemableDiscount('bienvenida', 'user-1')).resolves.toEqual(discount);
  });

  it('rejects a code already redeemed by the same account', async () => {
    mocks.findRedemption.mockResolvedValue({ id: 'redemption-1' });
    await expect(loadRedeemableDiscount('BIENVENIDA', 'user-1')).resolves.toBeNull();
  });

  it('increments the global counter only for the first successful redemption', async () => {
    mocks.insertReturning.mockResolvedValueOnce([{ id: 'redemption-1' }]);
    await expect(
      recordDiscountRedemption('discount-1', { id: 'salon-1', authUserId: 'user-1' }),
    ).resolves.toBe(true);
    expect(mocks.updateWhere).toHaveBeenCalledOnce();

    mocks.insertReturning.mockResolvedValueOnce([]);
    await expect(
      recordDiscountRedemption('discount-1', { id: 'salon-1', authUserId: 'user-1' }),
    ).resolves.toBe(false);
    expect(mocks.updateWhere).toHaveBeenCalledOnce();
  });
});
