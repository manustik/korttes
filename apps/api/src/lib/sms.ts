import { type Booking, getDb, type Salon, type Service, smsMessages } from '@korttes/db';
import { env } from '@korttes/shared/env';

/**
 * SMS via Afilnet's HTTP API using an alphanumeric sender ID (no phone number
 * involved). Afilnet is the cheapest provider covering both Spain (~0,04€) and
 * Andorra (~0,065€) and confirms alphanumeric sender support for Andorra.
 * When AFILNET_* env vars are missing, sending is disabled and the message is
 * logged instead — dev works without an account.
 *
 * Spain requires the alias (SMS_SENDER_ID, e.g. "KORTTES") to be registered
 * with the CNMC; Andorra does not.
 */

const AFILNET_ENDPOINT = 'https://www.afilnet.com/api/http/';

export function isSmsEnabled(): boolean {
  return Boolean(env.AFILNET_USER && env.AFILNET_PASSWORD);
}

/**
 * Best-effort E.164 normalization for the Spain/Andorra market:
 * 9 digits starting with 6/7 → +34, 6 digits → +376, otherwise expect +CC.
 */
export function normalizePhone(raw: string): string {
  const cleaned = raw.replace(/[\s.-]/g, '');
  if (cleaned.startsWith('+')) return cleaned;
  if (cleaned.startsWith('00')) return `+${cleaned.slice(2)}`;
  if (/^[67]\d{8}$/.test(cleaned)) return `+34${cleaned}`;
  if (/^[346]\d{5}$/.test(cleaned)) return `+376${cleaned}`;
  return `+${cleaned}`;
}

/**
 * Transliterates characters outside the GSM-7 charset so messages stay at
 * 160 chars/segment instead of dropping to 70 (UCS-2). GSM-7 already covers
 * à è é ì ò ù ü ñ ç, so only the common Spanish/Catalan offenders are mapped;
 * anything else exotic is left as-is (worst case: a more expensive segment).
 */
export function gsmSanitize(text: string): string {
  const map: Record<string, string> = {
    á: 'a',
    í: 'i',
    ó: 'o',
    ú: 'u',
    Á: 'A',
    Í: 'I',
    Ó: 'O',
    Ú: 'U',
    ï: 'i',
    '·': '.',
    '–': '-',
    '—': '-',
    '’': "'",
    '‘': "'",
    '“': '"',
    '”': '"',
    '…': '...',
  };
  return text.replace(/[áíóúÁÍÓÚï·–—’‘“”…]/g, (ch) => map[ch] ?? ch);
}

export async function sendSms(to: string, body: string): Promise<void> {
  const phone = normalizePhone(to);
  const safeBody = gsmSanitize(body);
  if (!isSmsEnabled()) {
    console.log(`[sms:disabled] to=${phone} body="${safeBody}"`);
    return;
  }
  // Afilnet expects the destination with country code but WITHOUT the '+'.
  const res = await fetch(AFILNET_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      class: 'sms',
      method: 'sendsms',
      user: env.AFILNET_USER ?? '',
      password: env.AFILNET_PASSWORD ?? '',
      from: env.SMS_SENDER_ID,
      to: phone.replace(/^\+/, ''),
      sms: safeBody,
      output: 'json',
    }),
  });
  if (!res.ok) {
    throw new Error(`Afilnet HTTP ${res.status}`);
  }
  // Afilnet returns { status: "SUCCESS" | "ERROR", ... } even on HTTP 200.
  const data = (await res.json().catch(() => null)) as { status?: string; error?: unknown } | null;
  if (data?.status !== 'SUCCESS') {
    throw new Error(`Afilnet error: ${JSON.stringify(data?.error ?? data)}`.slice(0, 300));
  }
}

/** GSM-7 segment count of an already-sanitized body (160 chars/segment). */
export function smsSegments(body: string): number {
  return Math.max(1, Math.ceil(gsmSanitize(body).length / 160));
}

interface SendAndLogArgs {
  to: string;
  body: string;
  salonId: string;
  kind: 'confirmation' | 'reminder' | 'other';
  bookingId?: string | null;
}

/**
 * Sends an SMS and records one row in `sms_messages` per attempt (sent/failed/
 * disabled) so the superadmin can count SMS per salon. Logging is wrapped in its
 * own try/catch and NEVER throws into the caller — booking creation stays safe.
 * The send error is still rethrown so existing fire-and-forget `.catch`es log it.
 */
export async function sendAndLogSms(args: SendAndLogArgs): Promise<void> {
  const { to, body, salonId, kind, bookingId } = args;
  const segments = smsSegments(body);

  const log = async (status: 'sent' | 'failed' | 'disabled', error?: string) => {
    try {
      await getDb()
        .insert(smsMessages)
        .values({
          salonId,
          bookingId: bookingId ?? null,
          to: normalizePhone(to),
          kind,
          status,
          segments,
          error: error ? error.slice(0, 500) : null,
        });
    } catch (err) {
      console.error('[sms] log insert failed', err);
    }
  };

  if (!isSmsEnabled()) {
    await sendSms(to, body); // logs to console in disabled mode
    await log('disabled');
    return;
  }
  try {
    await sendSms(to, body);
    await log('sent');
  } catch (err) {
    await log('failed', err instanceof Error ? err.message : String(err));
    throw err;
  }
}

type SmsLang = 'ca' | 'es';

function manageUrl(booking: Booking): string {
  return `${env.VITE_APP_URL}/b/${booking.cancelToken}`;
}

function formatLocal(booking: Booking, salon: Salon, lang: SmsLang): string {
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-AD' : 'ca-AD', {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: salon.timezone,
  }).format(booking.startsAt);
}

export function confirmationSms(booking: Booking, salon: Salon, service: Service): string {
  const lang = (booking.customerLang === 'es' ? 'es' : 'ca') as SmsLang;
  const when = formatLocal(booking, salon, lang);
  return lang === 'es'
    ? `${salon.name}: cita confirmada ${when} - ${service.name}. Ver o cancelar: ${manageUrl(booking)}`
    : `${salon.name}: cita confirmada ${when} - ${service.name}. Veure o cancel·lar: ${manageUrl(booking)}`;
}

export function reminderSms(booking: Booking, salon: Salon, service: Service): string {
  const lang = (booking.customerLang === 'es' ? 'es' : 'ca') as SmsLang;
  const when = formatLocal(booking, salon, lang);
  return lang === 'es'
    ? `Recordatorio ${salon.name}: ${when} - ${service.name}. Gestionar cita: ${manageUrl(booking)}`
    : `Recordatori ${salon.name}: ${when} - ${service.name}. Gestionar la cita: ${manageUrl(booking)}`;
}
