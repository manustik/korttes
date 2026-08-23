import { describe, expect, it } from 'vitest';
import { checkoutCustomerOptions } from './stripe.js';

describe('checkoutCustomerOptions', () => {
  it('prefills the email when Stripe must create a new customer', () => {
    expect(checkoutCustomerOptions(undefined, 'salon@example.com')).toEqual({
      customer_email: 'salon@example.com',
    });
  });

  it('allows Checkout to update tax details for an existing customer', () => {
    expect(checkoutCustomerOptions('cus_existing', 'salon@example.com')).toEqual({
      customer: 'cus_existing',
      customer_update: {
        name: 'auto',
        address: 'auto',
      },
    });
  });
});
