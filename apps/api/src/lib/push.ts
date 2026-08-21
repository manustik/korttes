import { getDb, pushSubscriptions } from '@korttes/db';
import { env } from '@korttes/shared/env';
import { eq, inArray } from 'drizzle-orm';
import webpush from 'web-push';

let configured: boolean | null = null;

/** Lazily configure web-push with the VAPID keys. Returns false if unset. */
function ensureConfigured(): boolean {
  if (configured !== null) return configured;
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    configured = false;
    return false;
  }
  webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
  configured = true;
  return true;
}

export interface PushPayload {
  title: string;
  body: string;
  /** Path to open when the notification is clicked (e.g. '/panel'). */
  url?: string;
}

export interface PushDeliveryResult {
  configured: boolean;
  subscriptions: number;
  delivered: number;
  failed: number;
  pruned: number;
}

/** Human-friendly date+time for notifications, e.g. "jue, 25 jun · 17:30". */
export function formatWhen(date: Date, timezone: string, locale = 'es-ES'): string {
  const parts = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: timezone,
  }).format(date);
  const time = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timezone,
  }).format(date);
  return `${parts} · ${time}`;
}

/**
 * Send a push notification to every device of an auth user. Prunes
 * subscriptions the push service reports as gone (404/410). Never throws —
 * safe to fire-and-forget so a notification failure can't break a booking.
 */
export async function sendPush(
  authUserId: string,
  payload: PushPayload,
): Promise<PushDeliveryResult> {
  if (!ensureConfigured()) {
    return { configured: false, subscriptions: 0, delivered: 0, failed: 0, pruned: 0 };
  }
  const db = getDb();
  const subs = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.authUserId, authUserId));
  if (subs.length === 0) {
    return { configured: true, subscriptions: 0, delivered: 0, failed: 0, pruned: 0 };
  }

  const data = JSON.stringify(payload);
  const dead: string[] = [];
  let delivered = 0;
  let failed = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          data,
        );
        delivered += 1;
      } catch (err) {
        failed += 1;
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) dead.push(s.endpoint);
        else console.error('[push] send failed', code ?? err);
      }
    }),
  );

  if (dead.length > 0) {
    try {
      await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.endpoint, dead));
    } catch (err) {
      console.error('[push] prune failed', err);
    }
  }

  return {
    configured: true,
    subscriptions: subs.length,
    delivered,
    failed,
    pruned: dead.length,
  };
}
