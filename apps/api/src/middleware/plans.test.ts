import { describe, expect, it } from 'vitest';
import { requiresProAdminPath } from './plans.js';

describe('feature boundaries', () => {
  it('allows core operations without a paid subscription', () => {
    for (const path of [
      '/bookings',
      '/bookings/uuid/cancel',
      '/services/configuration',
      '/plan',
      '/plan/professional',
      '/basic-stats',
      '/basic-protection',
      '/crm/clients',
      '/crm/clients/uuid',
      '/client-blocks/uuid',
      '/opening-hours',
      '/stylists/uuid/hours',
    ]) {
      expect(requiresProAdminPath(`/api/v1/admin${path}`, 'POST'), path).toBe(false);
    }
    expect(requiresProAdminPath('/api/v1/admin/protection', 'GET')).toBe(false);
  });
  it('protects advanced data and writes, including direct API requests', () => {
    for (const path of [
      '/stats',
      '/analytics/overview',
      '/team/uuid',
      '/operations/products',
      '/loyalty',
      '/reviews',
      '/rebook',
      '/customers/uuid',
      '/crm/import',
      '/crm/clients/uuid/note',
      '/worker-invite',
      '/stylists/by-uid',
      '/protection',
    ]) {
      expect(requiresProAdminPath(`/api/v1/admin${path}`, 'PATCH'), path).toBe(true);
    }
  });
});
