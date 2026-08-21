import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { assertRateLimit, rateLimit } from './rate-limit.js';

describe('rate limiting', () => {
  it('does not let a caller evade the IP limit by spoofing x-forwarded-for', async () => {
    const app = new Hono();
    app.use('*', rateLimit({ name: `ip-${crypto.randomUUID()}`, limit: 2, windowMs: 60_000 }));
    app.get('/', (c) => c.json({ ok: true }));

    const first = await app.request('/', {
      headers: { 'x-real-ip': '203.0.113.8', 'x-forwarded-for': '198.51.100.1' },
    });
    const second = await app.request('/', {
      headers: { 'x-real-ip': '203.0.113.8', 'x-forwarded-for': '198.51.100.2' },
    });
    const third = await app.request('/', {
      headers: { 'x-real-ip': '203.0.113.8', 'x-forwarded-for': '198.51.100.3' },
    });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(429);
  });

  it('can limit a verified user inside one tenant', () => {
    const key = crypto.randomUUID();
    expect(() =>
      assertRateLimit({ name: 'booking-user', key, limit: 1, windowMs: 60_000 }),
    ).not.toThrow();
    expect(() =>
      assertRateLimit({ name: 'booking-user', key, limit: 1, windowMs: 60_000 }),
    ).toThrowError('too_many_requests');
  });
});
