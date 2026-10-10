import { bookings, campaignDeliveries, customers, getDb, salonClients, salons } from '@korttes/db';
import { utcToLocalDateString } from '@korttes/shared';
import { and, asc, eq, gt, inArray, isNotNull, or } from 'drizzle-orm';
import { sendPush } from './push.js';

const BATCH_SIZE = 100;

export interface CrmCampaignResult {
  eligible: number;
  sent: number;
  skipped: number;
  failed: number;
}

function interpolate(message: string, values: Record<string, string>): string {
  return Object.entries(values).reduce(
    (result, [key, value]) => result.replaceAll(`{${key}}`, value),
    message,
  );
}

async function deliverCampaign(input: {
  salonId: string;
  salonClientId: string;
  authUserId: string;
  campaignType: 'birthday' | 'rebook';
  campaignKey: string;
  title: string;
  body: string;
  url: string;
}): Promise<'sent' | 'skipped' | 'failed'> {
  const db = getDb();
  const [claim] = await db
    .insert(campaignDeliveries)
    .values({
      salonId: input.salonId,
      salonClientId: input.salonClientId,
      campaignType: input.campaignType,
      campaignKey: input.campaignKey,
      status: 'sending',
    })
    .onConflictDoNothing()
    .returning({ id: campaignDeliveries.id });
  if (!claim) return 'skipped';

  try {
    const delivery = await sendPush(input.authUserId, {
      title: input.title,
      body: input.body,
      url: input.url,
    });
    const status = delivery.delivered > 0 ? 'sent' : 'skipped';
    const error =
      status === 'sent'
        ? null
        : !delivery.configured
          ? 'push_not_configured'
          : delivery.subscriptions === 0
            ? 'no_subscription'
            : 'delivery_failed';
    await db
      .update(campaignDeliveries)
      .set({ status, error, deliveredAt: new Date() })
      .where(eq(campaignDeliveries.id, claim.id));
    return status;
  } catch (error) {
    await db
      .update(campaignDeliveries)
      .set({
        status: 'failed',
        error: error instanceof Error ? error.message.slice(0, 500) : 'unknown_error',
        deliveredAt: new Date(),
      })
      .where(eq(campaignDeliveries.id, claim.id));
    return 'failed';
  }
}

/**
 * Runs idempotent opt-in CRM campaigns. It never sends email or SMS and never
 * blocks booking flows; the delivery ledger prevents duplicates across API replicas.
 */
export async function processCrmCampaigns(now = new Date()): Promise<CrmCampaignResult> {
  const db = getDb();
  const result: CrmCampaignResult = { eligible: 0, sent: 0, skipped: 0, failed: 0 };
  const configuredSalons = await db.query.salons.findMany({
    where: and(
      eq(salons.subscriptionStatus, 'active'),
      eq(salons.accessSuspended, false),
      gt(salons.currentPeriodEnd, now),
      or(eq(salons.birthdayCampaignEnabled, true), isNotNull(salons.rebookIntervalWeeks)),
    ),
  });

  for (const salon of configuredSalons) {
    let offset = 0;
    while (true) {
      const clientRows = await db
        .select({
          id: salonClients.id,
          name: salonClients.name,
          birthday: salonClients.birthday,
          authUserId: customers.authUserId,
        })
        .from(salonClients)
        .innerJoin(customers, eq(customers.id, salonClients.customerId))
        .where(and(eq(salonClients.salonId, salon.id), eq(salonClients.marketingConsent, true)))
        .orderBy(asc(salonClients.createdAt), asc(salonClients.id))
        .limit(BATCH_SIZE)
        .offset(offset);
      if (clientRows.length === 0) break;

      const bookingRows = await db.query.bookings.findMany({
        where: and(
          eq(bookings.salonId, salon.id),
          inArray(
            bookings.salonClientId,
            clientRows.map((client) => client.id),
          ),
        ),
        orderBy: [asc(bookings.startsAt)],
      });
      const bookingsByClient = new Map<string, typeof bookingRows>();
      for (const booking of bookingRows) {
        if (!booking.salonClientId) continue;
        const rows = bookingsByClient.get(booking.salonClientId) ?? [];
        rows.push(booking);
        bookingsByClient.set(booking.salonClientId, rows);
      }

      const localToday = utcToLocalDateString(now, salon.timezone);
      const birthdayKey = localToday.slice(5);
      for (const client of clientRows) {
        if (salon.birthdayCampaignEnabled && client.birthday?.slice(5) === birthdayKey) {
          result.eligible += 1;
          const defaultMessage =
            '{nombre}, todo el equipo de {negocio} te desea un feliz cumpleaños.';
          const outcome = await deliverCampaign({
            salonId: salon.id,
            salonClientId: client.id,
            authUserId: client.authUserId,
            campaignType: 'birthday',
            campaignKey: `${localToday.slice(0, 4)}-${birthdayKey}`,
            title: `¡Feliz cumpleaños, ${client.name}!`,
            body: interpolate(salon.birthdayCampaignMessage || defaultMessage, {
              nombre: client.name,
              negocio: salon.name,
            }),
            url: `/${salon.slug}`,
          });
          result[outcome] += 1;
        }

        if (!salon.rebookIntervalWeeks) continue;
        const rows = bookingsByClient.get(client.id) ?? [];
        const hasUpcoming = rows.some(
          (booking) => booking.status === 'confirmed' && booking.startsAt > now,
        );
        if (hasUpcoming) continue;
        const lastCompleted = [...rows]
          .reverse()
          .find(
            (booking) =>
              booking.status === 'completed' ||
              (booking.status === 'confirmed' && booking.startsAt < now),
          );
        if (!lastCompleted) continue;
        const dueAt = new Date(
          lastCompleted.startsAt.getTime() + salon.rebookIntervalWeeks * 7 * 86_400_000,
        );
        if (dueAt > now) continue;

        result.eligible += 1;
        const outcome = await deliverCampaign({
          salonId: salon.id,
          salonClientId: client.id,
          authUserId: client.authUserId,
          campaignType: 'rebook',
          campaignKey: lastCompleted.id,
          title: '¿Repetimos?',
          body: `${client.name}, ya puedes reservar tu próxima cita en ${salon.name}.`,
          url: `/${salon.slug}`,
        });
        result[outcome] += 1;
      }

      if (clientRows.length < BATCH_SIZE) break;
      offset += BATCH_SIZE;
    }
  }

  return result;
}
