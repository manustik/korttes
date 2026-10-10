/** No browser preference or misconfigured mock flag may grant production Pro. */
export function isBillingMockEnabled(config: {
  NODE_ENV?: string;
  BILLING_MOCK?: string;
}): boolean {
  return config.NODE_ENV !== 'production' && config.BILLING_MOCK === 'true';
}
