import { expect, it } from 'vitest';
import { isBillingMockEnabled } from './billing-policy';

it('never activates mock billing in production', () => {
  expect(isBillingMockEnabled({ NODE_ENV: 'production', BILLING_MOCK: 'true' })).toBe(false);
  expect(isBillingMockEnabled({ NODE_ENV: 'test', BILLING_MOCK: 'true' })).toBe(true);
  expect(isBillingMockEnabled({ NODE_ENV: 'development', BILLING_MOCK: 'false' })).toBe(false);
});
