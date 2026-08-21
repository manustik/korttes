import { createMiddleware } from 'hono/factory';
import { HTTPException } from 'hono/http-exception';

type Bucket = { count: number; resetsAt: number };
const buckets = new Map<string, Bucket>();

function clientIp(headers: Headers): string {
  return (
    headers.get('cf-connecting-ip') ??
    headers.get('x-real-ip') ??
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'unknown'
  );
}

/** Lightweight per-instance limiter. Dokploy currently runs one API replica;
 * move the counters to Redis before horizontally scaling. */
export function rateLimit(options: { name: string; limit: number; windowMs: number }) {
  return createMiddleware(async (c, next) => {
    const now = Date.now();
    const key = `${options.name}:${clientIp(c.req.raw.headers)}`;
    const current = buckets.get(key);
    const bucket =
      !current || current.resetsAt <= now
        ? { count: 0, resetsAt: now + options.windowMs }
        : current;

    bucket.count += 1;
    buckets.set(key, bucket);
    c.header('RateLimit-Limit', String(options.limit));
    c.header('RateLimit-Remaining', String(Math.max(0, options.limit - bucket.count)));
    c.header('RateLimit-Reset', String(Math.ceil(bucket.resetsAt / 1000)));

    if (bucket.count > options.limit) {
      c.header('Retry-After', String(Math.ceil((bucket.resetsAt - now) / 1000)));
      throw new HTTPException(429, { message: 'too_many_requests' });
    }

    // Bound memory even when attacked with many distinct IP values.
    if (buckets.size > 10_000) {
      for (const [bucketKey, value] of buckets) {
        if (value.resetsAt <= now) buckets.delete(bucketKey);
      }
    }
    await next();
  });
}
