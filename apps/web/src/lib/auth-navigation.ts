import { type AuthSearch, authContext } from '@korttes/shared';
import { destinationAfterAuth } from './api';

export async function authTarget(search: AuthSearch) {
  if (search.next && authContext(search.next) !== 'business') return { to: search.next };
  // Business entry may add a salon to an existing customer/worker account.
  if (search.next?.startsWith('/onboarding'))
    return { to: '/onboarding', search: { plan: search.plan ?? 'free' } };
  if (search.next && !search.plan && !search.next.startsWith('/activate'))
    return { to: search.next };
  const plan = search.plan ?? (search.next?.startsWith('/activate') ? 'pro' : undefined);
  const to = await destinationAfterAuth(plan);
  return {
    to: to === '/panel' && search.next?.startsWith('/panel') ? search.next : to,
    ...(to === '/onboarding' && plan ? { search: { plan } } : {}),
  };
}
