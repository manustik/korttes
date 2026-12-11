import { randomBytes, randomUUID } from 'node:crypto';
import { localToUtcIso, utcToLocalDateString } from '@korttes/shared';
import { createClient } from '@supabase/supabase-js';
import { eq, inArray, like } from 'drizzle-orm';
import { getDb } from './index';
import {
  bookingItems,
  bookings,
  campaignDeliveries,
  cashMovements,
  cashSessions,
  clientEntitlements,
  clientOffers,
  clientReferrals,
  clientSanctions,
  customerNotes,
  customers,
  inventoryMovements,
  loyaltyProgramRedemptions,
  loyaltyPrograms,
  loyaltyRedemptions,
  openingHours,
  products,
  promotions,
  reviews,
  saleItems,
  sales,
  salonBlocks,
  salonClients,
  salonClosures,
  salons,
  serviceComboItems,
  serviceOptions,
  serviceProductUsage,
  serviceStylists,
  services,
  stylistHours,
  stylists,
  teamLeaveRequests,
  teamTimeEntries,
  timeBlocks,
  waitlistEntries,
  workers,
} from './schema';

const DEMO_EMAIL = process.env.DEMO_EMAIL ?? 'demo@korttes.local';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? '';
const TIMEZONE = 'Europe/Madrid';

function addDays(value: string, amount: number): string {
  const date = new Date(`${value}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function weekday(value: string): number {
  return new Date(`${value}T12:00:00.000Z`).getUTCDay();
}

function at(date: string, minutes: number): Date {
  return new Date(localToUtcIso(date, minutes, TIMEZONE));
}

function required<T>(value: T | undefined, label: string): T {
  if (!value) throw new Error(`Missing seeded ${label}`);
  return value;
}

async function authUserId() {
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !secretKey) {
    throw new Error('VITE_SUPABASE_URL and SUPABASE_SECRET_KEY are required');
  }
  const password = DEMO_PASSWORD;
  if (!password) {
    throw new Error('DEMO_PASSWORD is required to run the demo seed (dev only)');
  }

  const supabase = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const created = await supabase.auth.admin.createUser({
    email: DEMO_EMAIL,
    password,
    email_confirm: true,
  });
  if (created.data.user) return created.data.user.id;

  const { data, error } = await supabase.auth.admin.listUsers({ perPage: 1_000 });
  if (error) throw error;
  const user = data.users.find((row) => row.email?.toLowerCase() === DEMO_EMAIL);
  if (!user) throw created.error ?? new Error('Could not create or find demo user');
  const updated = await supabase.auth.admin.updateUserById(user.id, { password });
  if (updated.error) throw updated.error;
  return user.id;
}

async function main() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error(
      'Refusing to run the demo seed in production. Set ALLOW_DEMO_SEED=true only if you really need demo data.',
    );
  }

  const db = getDb();
  const ownerId = await authUserId();
  const today = utcToLocalDateString(new Date(), TIMEZONE);

  await db.transaction(async (tx) => {
    let salon = await tx.query.salons.findFirst({ where: eq(salons.authUserId, ownerId) });
    if (!salon) {
      [salon] = await tx
        .insert(salons)
        .values({ authUserId: ownerId, name: 'Studio Korttes', slug: 'manustik' })
        .returning();
    }
    const demoSalon = required(salon, 'salon');
    const salonId = demoSalon.id;

    // Reset only the business data owned by the dedicated demo salon.
    await tx.delete(cashSessions).where(eq(cashSessions.salonId, salonId));
    await tx.delete(sales).where(eq(sales.salonId, salonId));
    await tx.delete(inventoryMovements).where(eq(inventoryMovements.salonId, salonId));
    await tx.delete(campaignDeliveries).where(eq(campaignDeliveries.salonId, salonId));
    await tx.delete(clientReferrals).where(eq(clientReferrals.salonId, salonId));
    await tx.delete(clientOffers).where(eq(clientOffers.salonId, salonId));
    await tx.delete(loyaltyPrograms).where(eq(loyaltyPrograms.salonId, salonId));
    await tx.delete(loyaltyRedemptions).where(eq(loyaltyRedemptions.salonId, salonId));
    await tx.delete(reviews).where(eq(reviews.salonId, salonId));
    await tx.delete(clientSanctions).where(eq(clientSanctions.salonId, salonId));
    await tx.delete(salonBlocks).where(eq(salonBlocks.salonId, salonId));
    await tx.delete(customerNotes).where(eq(customerNotes.salonId, salonId));
    await tx.delete(waitlistEntries).where(eq(waitlistEntries.salonId, salonId));
    await tx.delete(timeBlocks).where(eq(timeBlocks.salonId, salonId));
    await tx.delete(teamTimeEntries).where(eq(teamTimeEntries.salonId, salonId));
    await tx.delete(teamLeaveRequests).where(eq(teamLeaveRequests.salonId, salonId));
    await tx.delete(salonClosures).where(eq(salonClosures.salonId, salonId));
    await tx.delete(bookings).where(eq(bookings.salonId, salonId));
    await tx.delete(promotions).where(eq(promotions.salonId, salonId));
    await tx.delete(products).where(eq(products.salonId, salonId));
    await tx.delete(services).where(eq(services.salonId, salonId));
    await tx.delete(stylists).where(eq(stylists.salonId, salonId));
    await tx.delete(salonClients).where(eq(salonClients.salonId, salonId));
    await tx.delete(openingHours).where(eq(openingHours.salonId, salonId));
    await tx.delete(customers).where(like(customers.email, 'demo.%@korttes.local'));
    await tx.delete(workers).where(inArray(workers.uid, ['DEMOANA1', 'DEMOMARC1', 'DEMOLUCI1']));

    await tx
      .update(salons)
      .set({
        name: 'Studio Korttes',
        address: 'Carrer Prat de la Creu 25, Andorra la Vella',
        phone: '+376 800 125',
        publicNotice: 'Aceptamos pagos con tarjeta, efectivo y Bizum.',
        instagram: 'korttes.app',
        isPublic: true,
        timezone: TIMEZONE,
        slotGranularityMinutes: 5,
        subscriptionStatus: 'active',
        currentPeriodEnd: new Date('2036-12-31T23:59:59.000Z'),
        canceledAt: null,
        stripeCustomerId: null,
        stripeSubscriptionId: null,
        stripePriceId: null,
        stripeSubscriptionStatus: null,
        stripeCancelAtPeriodEnd: false,
        billingCountry: 'AD',
        billingName: 'Studio Korttes',
        billingTaxId: 'A-000000-X',
        billingParish: 'Andorra la Vella',
        billingAddress: 'Carrer Prat de la Creu 25',
        billingCity: 'Andorra la Vella',
        billingZip: 'AD500',
        loyaltyEnabled: true,
        loyaltyThreshold: 6,
        loyaltyReward: 'Un corte gratis',
        googleReviewUrl: 'https://g.page/r/korttes-demo/review',
        rebookIntervalWeeks: 5,
        birthdayCampaignEnabled: true,
        birthdayCampaignMessage: '¡Feliz cumpleaños! Esta semana tienes un tratamiento de regalo.',
        clientReferralEnabled: true,
        clientReferralReward: '5 € de descuento en tu próxima visita',
        clientReferralWelcomeReward: '10 % de descuento en tu primera cita',
        vipVisitThreshold: 8,
        vipSpendThresholdCents: 25_000,
        inactiveAfterDays: 90,
        assignmentStrategy: 'balanced',
        maxNoShows: 3,
        maxActiveBookings: 3,
        allowSameDay: true,
        minCancellationHours: 4,
        allowCustomerReschedule: true,
        sanctionMessage:
          'Has alcanzado el límite de ausencias. Llámanos y te ayudaremos a reservar.',
        newClientRequiresConfirmation: true,
        regularClientRequiresConfirmation: false,
        riskClientRequiresConfirmation: true,
        confirmationWindowHours: 12,
        autoReleaseUnconfirmed: true,
        workerInviteCode: 'EQUIPO-DEMO',
      })
      .where(eq(salons.id, salonId));

    await tx.insert(openingHours).values(
      [1, 2, 3, 4, 5, 6].map((day) => ({
        salonId,
        weekday: day,
        opensAt: '09:00',
        closesAt: day === 6 ? '14:00' : '19:00',
        breakStartsAt: day === 6 ? null : '13:30',
        breakEndsAt: day === 6 ? null : '15:00',
      })),
    );

    const workerRows = await tx
      .insert(workers)
      .values([
        {
          authUserId: randomUUID(),
          uid: 'DEMOANA1',
          name: 'Ana Torres',
          acceptedTermsAt: new Date(),
        },
        {
          authUserId: randomUUID(),
          uid: 'DEMOMARC1',
          name: 'Marcos Ruiz',
          acceptedTermsAt: new Date(),
        },
        {
          authUserId: randomUUID(),
          uid: 'DEMOLUCI1',
          name: 'Lucía Vega',
          acceptedTermsAt: new Date(),
        },
      ])
      .returning();
    const [anaWorker, marcosWorker, luciaWorker] = workerRows;

    const stylistRows = await tx
      .insert(stylists)
      .values([
        {
          salonId,
          name: 'Ana Torres',
          sortOrder: 0,
          workerId: required(anaWorker, 'Ana worker').id,
          role: 'manager',
          permissions: { agenda: true, clients: true, stats: true, operations: true },
          commissionBps: 4_000,
          productCommissionBps: 1_000,
          monthlyTargetCents: 450_000,
          employmentStartedAt: addDays(today, -540),
        },
        {
          salonId,
          name: 'Marcos Ruiz',
          sortOrder: 1,
          workerId: required(marcosWorker, 'Marcos worker').id,
          role: 'worker',
          permissions: { agenda: true, clients: true },
          commissionBps: 3_500,
          productCommissionBps: 800,
          monthlyTargetCents: 380_000,
          employmentStartedAt: addDays(today, -365),
        },
        {
          salonId,
          name: 'Lucía Vega',
          sortOrder: 2,
          workerId: required(luciaWorker, 'Lucía worker').id,
          role: 'worker',
          permissions: { agenda: true, clients: true },
          commissionBps: 3_500,
          productCommissionBps: 800,
          monthlyTargetCents: 350_000,
          employmentStartedAt: addDays(today, -220),
        },
      ])
      .returning();
    const ana = required(stylistRows[0], 'Ana stylist');
    const marcos = required(stylistRows[1], 'Marcos stylist');
    const lucia = required(stylistRows[2], 'Lucía stylist');

    await tx.insert(stylistHours).values([
      ...[2, 3, 4, 5, 6].map((day) => ({
        stylistId: ana.id,
        weekday: day,
        opensAt: '10:00',
        closesAt: day === 6 ? '14:00' : '19:00',
        breakStartsAt: day === 6 ? null : '14:00',
        breakEndsAt: day === 6 ? null : '15:00',
      })),
      ...[1, 2, 3, 4, 5].map((day) => ({
        stylistId: marcos.id,
        weekday: day,
        opensAt: '09:00',
        closesAt: '17:30',
        breakStartsAt: '13:30',
        breakEndsAt: '14:30',
      })),
      ...[1, 3, 4, 5, 6].map((day) => ({
        stylistId: lucia.id,
        weekday: day,
        opensAt: '10:00',
        closesAt: day === 6 ? '14:00' : '19:00',
        breakStartsAt: day === 6 ? null : '14:00',
        breakEndsAt: day === 6 ? null : '15:00',
      })),
    ]);

    const serviceRows = await tx
      .insert(services)
      .values([
        {
          salonId,
          name: 'Corte caballero',
          description: 'Corte personalizado y acabado profesional.',
          category: 'Barbería',
          durationMinutes: 30,
          priceCents: 1_800,
          rebookIntervalWeeks: 4,
          sortOrder: 0,
        },
        {
          salonId,
          name: 'Corte y barba',
          description: 'Corte, perfilado de barba y acabado.',
          category: 'Barbería',
          durationMinutes: 45,
          priceCents: 2_700,
          rebookIntervalWeeks: 4,
          sortOrder: 1,
        },
        {
          salonId,
          name: 'Arreglo de barba',
          description: 'Perfilado, recorte y cuidado de barba.',
          category: 'Barbería',
          durationMinutes: 20,
          priceCents: 1_200,
          sortOrder: 2,
        },
        {
          salonId,
          name: 'Corte mujer',
          description: 'Asesoramiento, lavado, corte y acabado.',
          category: 'Peluquería',
          durationMinutes: 45,
          priceCents: 2_500,
          intakePrompt: 'Cuéntanos brevemente qué cambio te gustaría realizar.',
          rebookIntervalWeeks: 7,
          sortOrder: 3,
        },
        {
          salonId,
          name: 'Color completo',
          description: 'Coloración completa con diagnóstico previo.',
          category: 'Color',
          durationMinutes: 120,
          priceCents: 6_500,
          minCancellationHours: 12,
          intakePrompt: '¿Llevas actualmente tinte, decoloración o henna?',
          rebookIntervalWeeks: 6,
          sortOrder: 4,
        },
        {
          salonId,
          name: 'Lavado y peinado',
          description: 'Lavado, tratamiento básico y peinado.',
          category: 'Peluquería',
          durationMinutes: 45,
          priceCents: 2_400,
          sortOrder: 5,
        },
        {
          salonId,
          name: 'Cambio de look completo',
          description: 'Color, corte y peinado en una única reserva.',
          category: 'Combos',
          kind: 'combo',
          durationMinutes: 180,
          priceCents: 7_900,
          minCancellationHours: 24,
          sortOrder: 6,
        },
      ])
      .returning();
    const cut = required(serviceRows[0], 'cut service');
    const cutBeard = required(serviceRows[1], 'cut and beard service');
    const beard = required(serviceRows[2], 'beard service');
    const womenCut = required(serviceRows[3], 'women cut service');
    const color = required(serviceRows[4], 'color service');
    const styling = required(serviceRows[5], 'styling service');
    const combo = required(serviceRows[6], 'combo service');

    await tx.insert(serviceOptions).values([
      {
        serviceId: cut.id,
        kind: 'variant',
        name: 'Corte clásico',
        durationMinutes: 30,
        priceCents: 1_800,
        isDefault: true,
        sortOrder: 0,
      },
      {
        serviceId: cut.id,
        kind: 'variant',
        name: 'Degradado',
        durationMinutes: 40,
        priceCents: 2_100,
        sortOrder: 1,
      },
      {
        serviceId: cut.id,
        kind: 'extra',
        name: 'Lavado',
        durationMinutes: 10,
        priceCents: 400,
        sortOrder: 0,
      },
      {
        serviceId: color.id,
        kind: 'variant',
        name: 'Cabello corto',
        durationMinutes: 100,
        priceCents: 5_500,
        isDefault: true,
        sortOrder: 0,
      },
      {
        serviceId: color.id,
        kind: 'variant',
        name: 'Cabello largo',
        durationMinutes: 150,
        priceCents: 8_000,
        sortOrder: 1,
      },
      {
        serviceId: color.id,
        kind: 'extra',
        name: 'Tratamiento nutritivo',
        durationMinutes: 20,
        priceCents: 1_200,
        sortOrder: 0,
      },
    ]);

    await tx.insert(serviceComboItems).values([
      { comboServiceId: combo.id, componentServiceId: color.id, sortOrder: 0 },
      { comboServiceId: combo.id, componentServiceId: womenCut.id, sortOrder: 1 },
      { comboServiceId: combo.id, componentServiceId: styling.id, sortOrder: 2 },
    ]);
    await tx.insert(serviceStylists).values([
      ...[cut, cutBeard, beard].flatMap((service) => [
        { serviceId: service.id, stylistId: marcos.id },
        { serviceId: service.id, stylistId: ana.id },
      ]),
      ...[womenCut, color, styling, combo].flatMap((service) => [
        { serviceId: service.id, stylistId: ana.id },
        { serviceId: service.id, stylistId: lucia.id },
      ]),
    ]);

    const promotionRows = await tx
      .insert(promotions)
      .values([
        {
          salonId,
          serviceId: styling.id,
          name: 'Martes tranquilos',
          kind: 'low_demand',
          discountPercent: 15,
          daysOfWeek: [2],
          startsAtTime: '15:00',
          endsAtTime: '17:00',
          startsOn: addDays(today, -60),
          endsOn: addDays(today, 90),
        },
        {
          salonId,
          name: 'Hueco de última hora',
          kind: 'last_minute',
          discountPercent: 10,
          daysOfWeek: [1, 2, 3, 4, 5],
          maxLeadHours: 6,
        },
      ])
      .returning();
    const quietTuesday = required(promotionRows[0], 'promotion');

    const birthdaySoon = addDays(today, 7).slice(5);
    const clientSeeds = [
      ['Marta López', 'marta.lopez@example.com', '+376 611 204', `1991-${birthdaySoon}`, 'online'],
      ['Carlos Martín', 'carlos.martin@example.com', '+376 622 315', '1987-02-14', 'online'],
      ['Paula García', 'paula.garcia@example.com', '+376 633 426', '1995-06-03', 'online'],
      ['Javier Romero', 'javier.romero@example.com', '+376 644 537', '1989-11-22', 'phone'],
      ['Sofía Navarro', 'sofia.navarro@example.com', '+376 655 648', '1998-04-17', 'online'],
      ['Daniel Ortiz', 'daniel.ortiz@example.com', '+376 666 759', '1985-09-28', 'walk_in'],
      ['Laura Sánchez', 'laura.sanchez@example.com', '+376 677 860', '1993-01-09', 'online'],
      ['Alejandro Díaz', 'alejandro.diaz@example.com', '+376 688 971', '1990-12-05', 'phone'],
      ['Elena Morales', 'elena.morales@example.com', '+376 699 182', '1984-07-19', 'online'],
      ['Pablo Torres', 'pablo.torres@example.com', '+376 610 293', '1997-03-11', 'walk_in'],
      ['Claudia Ruiz', 'claudia.ruiz@example.com', '+376 621 304', '1992-08-26', 'online'],
      ['Miguel Vega', 'miguel.vega@example.com', '+376 632 415', '1988-05-30', 'phone'],
      ['Isabel Castro', 'isabel.castro@example.com', '+376 643 526', '1996-10-08', 'online'],
      ['Álvaro Molina', 'alvaro.molina@example.com', '+376 654 637', '1986-01-25', 'walk_in'],
      ['Nuria Blanco', 'nuria.blanco@example.com', '+376 665 748', '1994-04-02', 'online'],
      ['Sergio Herrera', 'sergio.herrera@example.com', '+376 676 859', '1983-06-16', 'phone'],
      ['Cristina Ramos', 'cristina.ramos@example.com', '+376 687 960', '1999-09-12', 'online'],
      ['David Gil', 'david.gil@example.com', '+376 698 071', '1991-12-29', 'online'],
    ] as const;

    const accountCustomers = await tx
      .insert(customers)
      .values(
        clientSeeds.slice(0, 5).map(([name], index) => ({
          authUserId: randomUUID(),
          name,
          email: `demo.${index + 1}@korttes.local`,
          phone: clientSeeds[index]?.[2],
          acceptedTermsAt: new Date(),
        })),
      )
      .returning();

    const clientRows = await tx
      .insert(salonClients)
      .values(
        clientSeeds.map(([name, email, phone, birthday, source], index) => ({
          salonId,
          customerId: accountCustomers[index]?.id,
          name,
          email,
          phone,
          birthday,
          preferences: index % 3 === 0 ? 'Prefiere cita por la mañana.' : null,
          allergies: index === 2 ? 'Sensibilidad al amoníaco.' : null,
          styleNotes: index === 0 ? 'Color habitual: castaño avellana.' : null,
          internalNotes:
            index === 0
              ? 'Cliente VIP. Ofrecer bebida y confirmar el tono antes de empezar.'
              : index === 15
                ? 'Llamar antes de aceptar una nueva reserva.'
                : '',
          source,
          referralCode: `DEMOCL${String(index + 1).padStart(2, '0')}`,
          referredByCode: index === 4 ? 'DEMOCL01' : null,
          marketingConsent: index % 4 !== 0,
        })),
      )
      .returning();

    await tx.insert(clientReferrals).values({
      salonId,
      referrerSalonClientId: required(clientRows[0], 'referrer client').id,
      referredSalonClientId: required(clientRows[4], 'referred client').id,
      referrerReward: '5 € de descuento en tu próxima visita',
      referredReward: '10 % de descuento en tu primera cita',
      rewardedAt: at(addDays(today, -32), 12 * 60),
    });

    const allServices = [cut, cutBeard, beard, womenCut, color, styling, combo];
    const allStylists = [ana, marcos, lucia];
    const bookingValues: (typeof bookings.$inferInsert)[] = [];
    let bookingIndex = 0;

    for (let daysAgo = 178; daysAgo >= 1; daysAgo -= 2) {
      const date = addDays(today, -daysAgo);
      if (weekday(date) === 0) continue;
      const appointments = daysAgo % 5 === 0 ? 3 : 2;
      for (let position = 0; position < appointments; position += 1) {
        const stylist = required(
          allStylists[(bookingIndex + position) % allStylists.length],
          'historical stylist',
        );
        const service = required(
          allServices[(bookingIndex * 3 + position) % allServices.length],
          'historical service',
        );
        const client = required(
          clientRows[(bookingIndex * 5 + position) % clientRows.length],
          'historical client',
        );
        const startMinute = [9 * 60 + 15, 11 * 60, 15 * 60 + 15][position] ?? 9 * 60;
        const start = at(date, startMinute);
        const status =
          bookingIndex % 17 === 0 ? 'no_show' : bookingIndex % 11 === 0 ? 'cancelled' : 'completed';
        const discount = bookingIndex % 19 === 0 ? 300 : 0;
        const price = Math.max(0, service.priceCents - discount);
        bookingValues.push({
          salonId,
          stylistId: stylist.id,
          serviceId: service.id,
          salonClientId: client.id,
          customerId: client.customerId,
          customerName: client.name,
          customerPhone: client.phone,
          customerEmail: client.email,
          serviceNameSnapshot: service.name,
          durationMinutesSnapshot: service.durationMinutes,
          priceCentsSnapshot: price,
          source: ['online', 'phone', 'walk_in', 'admin'][bookingIndex % 4] as
            | 'online'
            | 'phone'
            | 'walk_in'
            | 'admin',
          promotionId: discount ? quietTuesday.id : null,
          startsAt: start,
          endsAt: new Date(start.getTime() + service.durationMinutes * 60_000),
          status,
          completedAt:
            status === 'completed'
              ? new Date(start.getTime() + service.durationMinutes * 60_000)
              : null,
          confirmationStatus: 'confirmed',
          confirmedAt: new Date(start.getTime() - 48 * 3_600_000),
          paymentState: status === 'completed' ? 'paid' : 'unpaid',
          paymentMethod:
            status === 'completed'
              ? bookingIndex % 3 === 0
                ? 'cash'
                : bookingIndex % 3 === 1
                  ? 'card'
                  : 'bizum'
              : null,
          amountPaidCents: status === 'completed' ? price : 0,
          tipCents: status === 'completed' && bookingIndex % 7 === 0 ? 200 : 0,
          cancellationReason: status === 'cancelled' ? 'Cambio de planes del cliente' : null,
          cancelledBy: status === 'cancelled' ? 'customer' : null,
          cancelledAt: status === 'cancelled' ? new Date(start.getTime() - 24 * 3_600_000) : null,
          cancelToken: randomBytes(24).toString('base64url'),
          createdAt: new Date(start.getTime() - ((bookingIndex % 12) + 2) * 86_400_000),
          reminderStatus: 'sent',
          reminderSentAt: new Date(start.getTime() - 24 * 3_600_000),
        });
        bookingIndex += 1;
      }
    }

    for (let offset = 0; offset <= 12; offset += 1) {
      const date = addDays(today, offset);
      if (weekday(date) === 0) continue;
      const count = offset === 0 ? 5 : 2;
      for (let position = 0; position < count; position += 1) {
        const stylist = required(allStylists[(offset + position) % 3], 'future stylist');
        const service = required(allServices[(offset * 2 + position) % 6], 'future service');
        const client = required(
          clientRows[(offset * 3 + position) % clientRows.length],
          'future client',
        );
        const startMinute =
          [9 * 60 + 30, 11 * 60, 12 * 60 + 15, 15 * 60 + 30, 17 * 60][position] ?? 10 * 60;
        const start = at(date, startMinute);
        bookingValues.push({
          salonId,
          stylistId: stylist.id,
          serviceId: service.id,
          salonClientId: client.id,
          customerId: client.customerId,
          customerName: client.name,
          customerPhone: client.phone,
          customerEmail: client.email,
          serviceNameSnapshot: service.name,
          durationMinutesSnapshot: service.durationMinutes,
          priceCentsSnapshot: service.priceCents,
          source: position % 2 === 0 ? 'online' : 'phone',
          startsAt: start,
          endsAt: new Date(start.getTime() + service.durationMinutes * 60_000),
          status: 'confirmed',
          confirmationStatus: 'confirmed',
          confirmedAt: new Date(start.getTime() - 36 * 3_600_000),
          paymentState: 'unpaid',
          cancelToken: randomBytes(24).toString('base64url'),
          createdAt: new Date(start.getTime() - ((offset % 5) + 2) * 86_400_000),
          reminderStatus: 'pending',
        });
      }
    }

    const insertedBookings = await tx.insert(bookings).values(bookingValues).returning();
    await tx.insert(bookingItems).values(
      insertedBookings.map((booking) => ({
        bookingId: booking.id,
        serviceId: booking.serviceId,
        kind: 'base' as const,
        name: booking.serviceNameSnapshot,
        durationMinutes: booking.durationMinutesSnapshot,
        priceCents: booking.priceCentsSnapshot,
        sortOrder: 0,
      })),
    );

    const completedBookings = insertedBookings.filter((row) => row.status === 'completed');
    for (let index = 0; index < accountCustomers.length; index += 1) {
      const customer = required(accountCustomers[index], 'review customer');
      const booking = completedBookings.find((row) => row.customerId === customer.id);
      if (!booking) continue;
      await tx.insert(reviews).values({
        salonId,
        customerId: customer.id,
        bookingId: booking.id,
        rating: [5, 5, 4, 5, 3][index] ?? 5,
        comment: [
          'Muy puntuales y el resultado quedó genial.',
          'Reservar fue facilísimo. Repetiré.',
          'Muy buen trato y asesoramiento.',
          'Todo perfecto, como siempre.',
          'Buen servicio, aunque tuve que esperar unos minutos.',
        ][index],
        createdAt: booking.endsAt,
      });
    }

    const loyaltyRows = await tx
      .insert(loyaltyPrograms)
      .values([
        {
          salonId,
          name: 'Cliente frecuente',
          metric: 'visits',
          threshold: 6,
          reward: 'Un corte gratis',
        },
        {
          salonId,
          serviceId: color.id,
          name: 'Color Lovers',
          metric: 'service_visits',
          threshold: 4,
          reward: 'Tratamiento nutritivo gratis',
        },
      ])
      .returning();
    await tx.insert(loyaltyProgramRedemptions).values({
      programId: required(loyaltyRows[0], 'loyalty program').id,
      salonClientId: required(clientRows[0], 'loyalty client').id,
      redeemedAt: at(addDays(today, -24), 12 * 60),
    });

    const offerRows = await tx
      .insert(clientOffers)
      .values([
        {
          salonId,
          serviceId: cut.id,
          kind: 'pack',
          name: 'Bono de 5 cortes',
          description: 'Cinco cortes para utilizar durante seis meses.',
          priceCents: 7_500,
          includedUnits: 5,
          validityDays: 180,
        },
        {
          salonId,
          kind: 'gift_card',
          name: 'Tarjeta regalo 50 €',
          description: 'Canjeable por cualquier servicio.',
          priceCents: 5_000,
          balanceCents: 5_000,
          validityDays: 365,
        },
        {
          salonId,
          kind: 'membership',
          name: 'Club Korttes',
          description: 'Dos servicios al mes y prioridad de reserva.',
          priceCents: 3_500,
          includedUnits: 2,
          validityDays: 30,
        },
      ])
      .returning();
    await tx.insert(clientEntitlements).values([
      {
        offerId: required(offerRows[0], 'pack offer').id,
        salonClientId: required(clientRows[1], 'pack client').id,
        unitsRemaining: 3,
        startsAt: at(addDays(today, -28), 10 * 60),
        endsAt: at(addDays(today, 152), 23 * 60 + 59),
        paymentMethod: 'card',
        amountPaidCents: 7_500,
      },
      {
        offerId: required(offerRows[2], 'membership offer').id,
        salonClientId: required(clientRows[2], 'membership client').id,
        unitsRemaining: 1,
        startsAt: at(addDays(today, -8), 10 * 60),
        endsAt: at(addDays(today, 22), 23 * 60 + 59),
        paymentMethod: 'card',
        amountPaidCents: 3_500,
      },
    ]);

    const riskyClient = required(clientRows[15], 'risk client');
    const riskyAccount = required(accountCustomers[3], 'risk customer');
    const noShowBooking = insertedBookings.find(
      (row) => row.salonClientId === riskyClient.id && row.status === 'no_show',
    );
    await tx.insert(clientSanctions).values([
      {
        salonId,
        salonClientId: riskyClient.id,
        bookingId: noShowBooking?.id,
        action: 'warning',
        reason: 'Segunda ausencia registrada',
        actor: 'system',
        createdAt: at(addDays(today, -21), 18 * 60),
      },
      {
        salonId,
        salonClientId: riskyClient.id,
        bookingId: noShowBooking?.id,
        action: 'blocked',
        reason: 'Límite de ausencias alcanzado',
        actor: 'system',
        createdAt: at(addDays(today, -7), 18 * 60),
      },
    ]);
    await tx
      .insert(salonBlocks)
      .values({ salonId, customerId: riskyAccount.id, createdAt: at(addDays(today, -7), 18 * 60) });
    await tx.insert(customerNotes).values({
      salonId,
      customerId: riskyAccount.id,
      note: 'Contactar por teléfono antes de confirmar una nueva reserva.',
    });

    await tx.insert(timeBlocks).values([
      {
        salonId,
        stylistId: marcos.id,
        startsAt: at(addDays(today, 2), 13 * 60),
        endsAt: at(addDays(today, 2), 14 * 60 + 30),
        reason: 'Formación interna',
      },
      {
        salonId,
        startsAt: at(addDays(today, 5), 14 * 60),
        endsAt: at(addDays(today, 5), 15 * 60),
        reason: 'Reunión de equipo',
      },
    ]);
    await tx.insert(salonClosures).values({ salonId, date: addDays(today, 32) });
    await tx.insert(teamLeaveRequests).values([
      {
        salonId,
        stylistId: lucia.id,
        startsOn: addDays(today, 18),
        endsOn: addDays(today, 20),
        reason: 'Asuntos personales',
        status: 'approved',
        reviewedAt: new Date(),
      },
      {
        salonId,
        stylistId: ana.id,
        startsOn: addDays(today, 45),
        endsOn: addDays(today, 48),
        reason: 'Vacaciones',
        status: 'pending',
      },
    ]);
    await tx.insert(teamTimeEntries).values(
      [ana, marcos, lucia].flatMap((stylist, index) =>
        [1, 2, 3].map((daysAgo) => {
          const date = addDays(today, -(daysAgo + index * 2));
          const start = at(date, 9 * 60 + index * 30);
          return {
            salonId,
            stylistId: stylist.id,
            clockedInAt: start,
            clockedOutAt: new Date(start.getTime() + 8 * 3_600_000),
            note: daysAgo === 1 ? 'Jornada completa' : null,
          };
        }),
      ),
    );

    const productRows = await tx
      .insert(products)
      .values([
        {
          salonId,
          name: 'Champú profesional',
          sku: 'CH-PRO-01',
          priceCents: 1_600,
          costCents: 650,
          stockQuantity: 18,
          lowStockThreshold: 5,
        },
        {
          salonId,
          name: 'Mascarilla nutritiva',
          sku: 'MAS-NUT-01',
          priceCents: 2_200,
          costCents: 900,
          stockQuantity: 4,
          lowStockThreshold: 5,
        },
        {
          salonId,
          name: 'Cera mate',
          sku: 'CER-MAT-01',
          priceCents: 1_450,
          costCents: 520,
          stockQuantity: 12,
          lowStockThreshold: 4,
        },
        {
          salonId,
          name: 'Aceite para barba',
          sku: 'ACE-BAR-01',
          priceCents: 1_800,
          costCents: 700,
          stockQuantity: 7,
          lowStockThreshold: 3,
        },
        {
          salonId,
          name: 'Oxidante 20 vol.',
          sku: 'OXI-20-01',
          priceCents: 950,
          costCents: 400,
          stockQuantity: 3,
          lowStockThreshold: 4,
        },
        {
          salonId,
          name: 'Protector térmico',
          sku: 'PRO-TER-01',
          priceCents: 1_900,
          costCents: 760,
          stockQuantity: 15,
          lowStockThreshold: 5,
        },
      ])
      .returning();
    const shampoo = required(productRows[0], 'shampoo');
    const mask = required(productRows[1], 'mask');
    const wax = required(productRows[2], 'wax');
    const beardOil = required(productRows[3], 'beard oil');
    const oxidant = required(productRows[4], 'oxidant');
    const heatProtector = required(productRows[5], 'heat protector');
    await tx.insert(serviceProductUsage).values([
      { serviceId: cut.id, productId: wax.id, quantity: 1 },
      { serviceId: cutBeard.id, productId: beardOil.id, quantity: 1 },
      { serviceId: color.id, productId: oxidant.id, quantity: 1 },
      { serviceId: color.id, productId: mask.id, quantity: 1 },
      { serviceId: styling.id, productId: shampoo.id, quantity: 1 },
      { serviceId: styling.id, productId: heatProtector.id, quantity: 1 },
    ]);
    await tx.insert(inventoryMovements).values(
      productRows.flatMap((product, index) => [
        {
          salonId,
          productId: product.id,
          kind: 'purchase' as const,
          quantityDelta: product.stockQuantity + 10,
          note: 'Entrada inicial de proveedor',
          createdAt: at(addDays(today, -45 - index), 9 * 60),
        },
        {
          salonId,
          productId: product.id,
          kind: 'sale' as const,
          quantityDelta: -10,
          note: 'Ventas y consumo acumulado',
          createdAt: at(addDays(today, -8 - index), 18 * 60),
        },
      ]),
    );

    const saleBookings = completedBookings.slice(-18);
    const saleRows = await tx
      .insert(sales)
      .values(
        saleBookings.map((booking, index) => ({
          salonId,
          salonClientId: booking.salonClientId,
          bookingId: booking.id,
          stylistId: booking.stylistId,
          saleNumber: `DEMO-${today.replaceAll('-', '')}-${String(index + 1).padStart(3, '0')}`,
          invoiceNumber: `F-DEMO-${today.slice(0, 4)}-${String(index + 1).padStart(4, '0')}`,
          status: 'paid' as const,
          paymentMethod: booking.paymentMethod,
          subtotalCents: booking.priceCentsSnapshot,
          tipCents: booking.tipCents,
          totalCents: booking.priceCentsSnapshot + booking.tipCents,
          paidAt: booking.endsAt,
          createdAt: booking.endsAt,
          updatedAt: booking.endsAt,
        })),
      )
      .returning();
    await tx.insert(saleItems).values(
      saleRows.map((sale, index) => {
        const booking = required(saleBookings[index], 'sale booking');
        return {
          saleId: sale.id,
          serviceId: booking.serviceId,
          description: booking.serviceNameSnapshot,
          quantity: 1,
          unitPriceCents: booking.priceCentsSnapshot,
          totalCents: booking.priceCentsSnapshot,
        };
      }),
    );

    const cashRows = await tx
      .insert(cashSessions)
      .values([
        {
          salonId,
          status: 'closed',
          openingBalanceCents: 10_000,
          expectedClosingCents: 32_600,
          actualClosingCents: 32_600,
          note: 'Caja cuadrada',
          openedAt: at(addDays(today, -3), 8 * 60 + 45),
          closedAt: at(addDays(today, -3), 19 * 60 + 10),
        },
        {
          salonId,
          status: 'closed',
          openingBalanceCents: 10_000,
          expectedClosingCents: 29_400,
          actualClosingCents: 29_200,
          note: 'Diferencia de 2 € revisada',
          openedAt: at(addDays(today, -2), 8 * 60 + 45),
          closedAt: at(addDays(today, -2), 19 * 60 + 5),
        },
        {
          salonId,
          status: 'open',
          openingBalanceCents: 10_000,
          note: 'Caja del día',
          openedAt: at(today, 8 * 60 + 45),
        },
      ])
      .returning();
    const openCash = required(cashRows[2], 'open cash session');
    await tx.insert(cashMovements).values([
      { cashSessionId: openCash.id, amountCents: 1_800, reason: 'Corte caballero' },
      { cashSessionId: openCash.id, amountCents: 2_400, reason: 'Lavado y peinado' },
      { cashSessionId: openCash.id, amountCents: -1_500, reason: 'Compra de material urgente' },
    ]);

    await tx.insert(waitlistEntries).values({
      salonId,
      serviceId: color.id,
      customerId: required(accountCustomers[0], 'waitlist customer').id,
      preferredStylistId: ana.id,
      date: addDays(today, 3),
      dateTo: addDays(today, 5),
      timeFrom: '15:00',
      timeTo: '19:00',
      priorityScore: 25,
      customerLang: 'es',
      status: 'active',
    });
  });

  console.log(`Demo ready — ${DEMO_EMAIL} (password from DEMO_PASSWORD)`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
