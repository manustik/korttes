import { describe, expect, it } from 'vitest';
import { authContext, parseAuthSearch, safeAuthNext, signupReturnUrl } from './auth-flow';
import { onboardingSchema } from './schemas';

describe('signup navigation intent', () => {
  it.each([
    '//evil.test',
    '/\\evil.test',
    'https://evil.test',
    '/%2f%2fevil',
    '/\nevil',
    '/%5cevil',
  ])('rejects unsafe redirects: %s', (path) => {
    expect(safeAuthNext(path)).toBeUndefined();
  });
  it('keeps internal booking and invitation paths', () => {
    expect(safeAuthNext('/trabajador?invite=ABC123')).toBe('/trabajador?invite=ABC123');
    expect(safeAuthNext('/la-pelu?service=123')).toBe('/la-pelu?service=123');
  });
  it('separates account role from business plan choice', () => {
    expect(authContext('/activate')).toBe('business');
    expect(authContext('/trabajador?invite=ABC')).toBe('worker');
    expect(authContext('/mis-reservas')).toBe('customer');
    expect(parseAuthSearch({ plan: 'admin' })).toEqual({});
    expect(parseAuthSearch({ next: '/mis-reservas', plan: 'pro' })).toEqual({
      next: '/mis-reservas',
    });
    expect(parseAuthSearch({ next: '/trabajador', plan: 'pro' })).toEqual({ next: '/trabajador' });
  });
  it('preserves the selection on the confirmation email return without storing privileges', () => {
    expect(signupReturnUrl('https://korttes.com', { plan: 'pro' })).toBe(
      'https://korttes.com/login?plan=pro',
    );
    expect(signupReturnUrl('https://korttes.com', { next: '/trabajador?invite=ABC' })).toBe(
      'https://korttes.com/login?next=%2Ftrabajador%3Finvite%3DABC',
    );
  });
});

describe('onboarding boundary', () => {
  const input = {
    salon: { name: 'Studio Test', slug: 'studio-test' },
    openingHours: [{ weekday: 1, opensAt: '09:00', closesAt: '18:00' }],
    stylist: { name: 'Alex' },
    service: { name: 'Corte a medida', durationMinutes: 35, priceCents: 1800 },
  };
  it('accepts a complete initial configuration in five-minute intervals', () => {
    expect(onboardingSchema.safeParse(input).success).toBe(true);
  });
  it.each([
    'activate',
    'acceso',
    'trabajador',
    'mis-reservas',
    'legal',
    'negocio',
  ])('rejects public links conflicting with %s', (slug) => {
    expect(onboardingSchema.safeParse({ ...input, salon: { ...input.salon, slug } }).success).toBe(
      false,
    );
  });
  it('rejects privilege injection, empty hours and invalid prices', () => {
    expect(onboardingSchema.safeParse({ ...input, plan: 'pro' }).success).toBe(false);
    expect(
      onboardingSchema.safeParse({
        ...input,
        salon: { ...input.salon, subscriptionStatus: 'active' },
      }).success,
    ).toBe(false);
    expect(onboardingSchema.safeParse({ ...input, openingHours: [] }).success).toBe(false);
    expect(
      onboardingSchema.safeParse({ ...input, service: { ...input.service, priceCents: -1 } })
        .success,
    ).toBe(false);
  });
});
