import type { Booking, Salon, Service, Stylist } from '@korttes/db';
import { env } from '@korttes/shared/env';

/**
 * Transactional email via Resend's REST API. When RESEND_API_KEY is missing,
 * sending is disabled and the message is logged instead — dev keeps working
 * without an account.
 */

export function isEmailEnabled(): boolean {
  return Boolean(env.RESEND_API_KEY);
}

export async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  if (!isEmailEnabled()) {
    console.log(`[email:disabled] to=${to} subject="${subject}"`);
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, html }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Resend ${res.status}: ${detail.slice(0, 300)}`);
  }
}

type EmailLang = 'ca' | 'es';

interface BookingEmailCtx {
  booking: Booking;
  salon: Salon;
  service: Service;
  stylist?: Stylist | null;
}

const COPY = {
  ca: {
    confirmedSubject: (salon: string) => `Cita confirmada a ${salon}`,
    reminderSubject: (salon: string) => `Recordatori: demà tens cita a ${salon}`,
    confirmedTitle: 'Cita confirmada!',
    reminderTitle: 'Recordatori de la teva cita',
    with: 'amb',
    manage: 'Veure o cancel·lar la cita',
    footer: 'Has rebut aquest correu perquè vas reservar una cita.',
  },
  es: {
    confirmedSubject: (salon: string) => `Cita confirmada en ${salon}`,
    reminderSubject: (salon: string) => `Recordatorio: mañana tienes cita en ${salon}`,
    confirmedTitle: '¡Cita confirmada!',
    reminderTitle: 'Recordatorio de tu cita',
    with: 'con',
    manage: 'Ver o cancelar la cita',
    footer: 'Has recibido este correo porque reservaste una cita.',
  },
} satisfies Record<EmailLang, Record<string, unknown>>;

function bookingEmailHtml(ctx: BookingEmailCtx, kind: 'confirmed' | 'reminder'): string {
  const { booking, salon, service, stylist } = ctx;
  const lang: EmailLang = booking.customerLang === 'es' ? 'es' : 'ca';
  const copy = COPY[lang];
  const when = new Intl.DateTimeFormat(lang === 'es' ? 'es-AD' : 'ca-AD', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: salon.timezone,
  }).format(booking.startsAt);
  const url = `${env.VITE_APP_URL}/b/${booking.cancelToken}`;
  const title = kind === 'confirmed' ? copy.confirmedTitle : copy.reminderTitle;
  const stylistLine = stylist ? ` · ${copy.with} ${stylist.name}` : '';
  const address = salon.address
    ? `<p style="margin:4px 0;color:#57514a;">${salon.address}</p>`
    : '';

  return `<!doctype html>
<html lang="${lang}">
<body style="margin:0;padding:24px;background:#f6f3ec;font-family:Helvetica,Arial,sans-serif;color:#1d1a16;">
  <div style="max-width:480px;margin:0 auto;">
    <p style="font-size:22px;font-weight:bold;margin:0 0 16px;">korttes</p>
    <div style="background:#ffffff;border:1px solid #e0d9cc;border-radius:16px;padding:24px;">
      <h1 style="font-size:22px;margin:0 0 16px;">${title}</h1>
      <p style="font-size:18px;margin:0 0 4px;font-weight:bold;">${salon.name}</p>
      ${address}
      <p style="margin:16px 0 4px;font-size:16px;text-transform:capitalize;">${when}</p>
      <p style="margin:0 0 20px;color:#57514a;">${service.name}${stylistLine}</p>
      <a href="${url}" style="display:inline-block;background:#b4500f;color:#f6f3ec;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:bold;">${copy.manage}</a>
    </div>
    <p style="font-size:12px;color:#8a8378;margin-top:16px;">${copy.footer}</p>
  </div>
</body>
</html>`;
}

export async function sendBookingConfirmationEmail(ctx: BookingEmailCtx): Promise<void> {
  if (!ctx.booking.customerEmail) return;
  const lang: EmailLang = ctx.booking.customerLang === 'es' ? 'es' : 'ca';
  await sendEmail(
    ctx.booking.customerEmail,
    COPY[lang].confirmedSubject(ctx.salon.name),
    bookingEmailHtml(ctx, 'confirmed'),
  );
}

export async function sendBookingReminderEmail(ctx: BookingEmailCtx): Promise<void> {
  if (!ctx.booking.customerEmail) return;
  const lang: EmailLang = ctx.booking.customerLang === 'es' ? 'es' : 'ca';
  await sendEmail(
    ctx.booking.customerEmail,
    COPY[lang].reminderSubject(ctx.salon.name),
    bookingEmailHtml(ctx, 'reminder'),
  );
}
