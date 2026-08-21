import { createMiddleware } from 'hono/factory';
import { HTTPException } from 'hono/http-exception';

type Bucket = { count: number; resetsAt: number };
const buckets = new Map<string, Bucket>();

function clientIp(headers: Headers): string {
  // Traefik overwrites x-real-ip. Do not trust a client-supplied
  // x-forwarded-for value as a limiter key.
  return headers.get('cf-connecting-ip') ?? headers.get('x-real-ip') ?? 'unknown';
}

function consume(options: { name: string; key: string; limit: number; windowMs: number }) {
  const now = Date.now();
  const bucketKey = `${options.name}:${options.key}`;
  const current = buckets.get(bucketKey);
  const bucket =
    !current || current.resetsAt <= now ? { count: 0, resetsAt: now + options.windowMs } : current;

  bucket.count += 1;
  buckets.set(bucketKey, bucket);

  if (buckets.size > 10_000) {
    for (const [key, value] of buckets) {
      if (value.resetsAt <= now) buckets.delete(key);
    }
    while (buckets.size > 9_000) {
      const oldest = buckets.keys().next().value;
      if (oldest === undefined) break;
      buckets.delete(oldest);
    }
  }

  return { ...bucket, exceeded: bucket.count > options.limit, now };
}

/** Additional limiter for a verified identity, normally auth user + tenant. */
export function assertRateLimit(options: {
  name: string;
  key: string;
  limit: number;
  windowMs: number;
}): void {
  const result = consume(options);
  if (result.exceeded) {
    throw new HTTPException(429, { message: 'too_many_requests' });
  }
}

/** Lightweight per-instance limiter. Dokploy currently runs one API replica;
 * move the counters to Redis before horizontally scaling. */
export function rateLimit(options: { name: string; limit: number; windowMs: number }) {
  return createMiddleware(async (c, next) => {
    const result = consume({ ...options, key: clientIp(c.req.raw.headers) });
    c.header('RateLimit-Limit', String(options.limit));
    c.header('RateLimit-Remaining', String(Math.max(0, options.limit - result.count)));
    c.header('RateLimit-Reset', String(Math.ceil(result.resetsAt / 1000)));

    if (result.exceeded) {
      c.header('Retry-After', String(Math.ceil((result.resetsAt - result.now) / 1000)));
      throw new HTTPException(429, { message: 'too_many_requests' });
    }
    await next();
  });
}
