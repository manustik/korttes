import { describe, expect, it } from 'vitest';
import { app } from './index.js';

describe('API origin migration', () => {
  it('keeps the primary health endpoint available', async () => {
    const response = await app.request('https://api.korttes.com/api/v1/health');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('redirects the legacy API host to the primary origin', async () => {
    const response = await app.request(
      'https://api.korttes.manustik.com/api/v1/health?source=legacy',
      { redirect: 'manual' },
    );

    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe(
      'https://api.korttes.com/api/v1/health?source=legacy',
    );
  });
});
