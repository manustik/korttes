import { describe, expect, it } from 'vitest';
import {
  checkoutCustomerOptions,
  checkoutDiscountOptions,
  checkoutPaymentMethodOptions,
} from './stripe.js';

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

describe('checkoutDiscountOptions', () => {
  it('applies the generated coupon without sending promotion-code settings', () => {
    expect(checkoutDiscountOptions('coupon_test')).toEqual({
      discounts: [{ coupon: 'coupon_test' }],
    });
  });

  it('omits discount-related parameters when no coupon is applied', () => {
    expect(checkoutDiscountOptions(null)).toEqual({});
  });
});

describe('checkoutPaymentMethodOptions', () => {
  it('always collects a card even when a coupon makes the first invoice free', () => {
    expect(checkoutPaymentMethodOptions()).toEqual({
      payment_method_collection: 'always',
    });
  });
});
