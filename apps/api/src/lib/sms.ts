import type { Booking, Salon, Service } from '@korttes/db';
import { env } from '@korttes/shared/env';

/**
 * SMS via Twilio's REST API using an alphanumeric sender ID (no phone number
 * involved). When TWILIO_* env vars are missing, sending is disabled and the
 * message is logged instead - dev keeps working without an account.
 */

export function isSmsEnabled(): boolean {
  return Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN);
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
  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(
          `${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`,
        ).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ To: phone, From: env.SMS_SENDER_ID, Body: safeBody }),
    },
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Twilio ${res.status}: ${detail.slice(0, 300)}`);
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
