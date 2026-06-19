import { randomBytes } from 'node:crypto';
import { localToUtcIso, utcToLocalDateString } from '@korttes/shared';
import { createClient } from '@supabase/supabase-js';
import { eq } from 'drizzle-orm';
import { getDb } from './index';
import { bookings, customers, openingHours, salons, services, stylists } from './schema';

/**
 * Idempotent demo seed: auth user demo@korttes.local / REDACTED_DEMO_PASSWORD,
 * salon "demo" with Mon–Sat 09:00–19:00 (break 13–15), 2 stylists,
 * 3 services and a couple of bookings today.
 */
async function main() {
  const db = getDb();
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !secretKey) {
    throw new Error('VITE_SUPABASE_URL and SUPABASE_SECRET_KEY are required');
  }
  const supabase = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const email = 'demo@korttes.local';
  const password = 'REDACTED_DEMO_PASSWORD';

  let authUserId: string;
  const created = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (created.data.user) {
    authUserId = created.data.user.id;
  } else {
    const { data: list, error } = await supabase.auth.admin.listUsers();
    if (error) throw error;
    const existing = list.users.find((u) => u.email === email);
    if (!existing) throw created.error ?? new Error('Could not create or find demo user');
    authUserId = existing.id;
  }

  let salon = await db.query.salons.findFirst({ where: eq(salons.slug, 'demo') });
  if (!salon) {
    [salon] = await db
      .insert(salons)
      .values({
        authUserId,
        name: 'Demo Studio',
        slug: 'demo',
        address: 'Carrer Major 1, Andorra la Vella',
        phone: '+376 600 000',
      })
      .returning();
  }
  if (!salon) throw new Error('Failed to create demo salon');

  const existingHours = await db.query.openingHours.findFirst({
    where: eq(openingHours.salonId, salon.id),
  });
  if (!existingHours) {
    // Monday (1) to Saturday (6); Sunday closed.
    await db.insert(openingHours).values(
      [1, 2, 3, 4, 5, 6].map((weekday) => ({
        salonId: salon.id,
        weekday,
        opensAt: '09:00',
        closesAt: '19:00',
        breakStartsAt: '13:00',
        breakEndsAt: '15:00',
      })),
    );
  }

  let salonStylists = await db.query.stylists.findMany({ where: eq(stylists.salonId, salon.id) });
  if (salonStylists.length === 0) {
    salonStylists = await db
      .insert(stylists)
      .values([
        { salonId: salon.id, name: 'Laura', sortOrder: 0 },
        { salonId: salon.id, name: 'Marc', sortOrder: 1 },
      ])
      .returning();
  }

  let salonServices = await db.query.services.findMany({ where: eq(services.salonId, salon.id) });
  if (salonServices.length === 0) {
    salonServices = await db
      .insert(services)
      .values([
        {
          salonId: salon.id,
          name: 'Tall de cabell',
          durationMinutes: 30,
          priceCents: 1800,
          sortOrder: 0,
        },
        {
          salonId: salon.id,
          name: 'Tall + rentat',
          durationMinutes: 45,
          priceCents: 2500,
          sortOrder: 1,
        },
        { salonId: salon.id, name: 'Color', durationMinutes: 90, priceCents: 5500, sortOrder: 2 },
      ])
      .returning();
  }

  const existingBookings = await db.query.bookings.findFirst({
    where: eq(bookings.salonId, salon.id),
  });
  if (!existingBookings) {
    const today = utcToLocalDateString(new Date(), salon.timezone);
    const cut = salonServices[0];
    const color = salonServices[2];
    const laura = salonStylists[0];
    const marc = salonStylists[1];
    if (cut && color && laura && marc) {
      await db.insert(bookings).values([
        {
          salonId: salon.id,
          stylistId: laura.id,
          serviceId: cut.id,
          customerName: 'Anna Puig',
          customerPhone: '+376 611 111',
          startsAt: new Date(localToUtcIso(today, 10 * 60, salon.timezone)),
          endsAt: new Date(localToUtcIso(today, 10 * 60 + cut.durationMinutes, salon.timezone)),
          cancelToken: randomBytes(24).toString('base64url'),
        },
        {
          salonId: salon.id,
          stylistId: marc.id,
          serviceId: color.id,
          customerName: 'Jordi Vila',
          customerPhone: '+376 622 222',
          startsAt: new Date(localToUtcIso(today, 16 * 60, salon.timezone)),
          endsAt: new Date(localToUtcIso(today, 16 * 60 + color.durationMinutes, salon.timezone)),
          cancelToken: randomBytes(24).toString('base64url'),
        },
      ]);
    }
  }

  // ── Demo client account (so /my works and routing sends it to /my) ─────────
  const clientEmail = 'client@test.com';
  const clientPassword = 'REDACTED_DEMO_PASSWORD';
  let clientAuthId: string | undefined;
  const clientCreated = await supabase.auth.admin.createUser({
    email: clientEmail,
    password: clientPassword,
    email_confirm: true,
  });
  if (clientCreated.data.user) {
    clientAuthId = clientCreated.data.user.id;
  } else {
    const { data: list } = await supabase.auth.admin.listUsers();
    clientAuthId = list?.users.find((u) => u.email === clientEmail)?.id;
  }
  if (clientAuthId) {
    const existingCustomer = await db.query.customers.findFirst({
      where: eq(customers.authUserId, clientAuthId),
    });
    if (!existingCustomer) {
      await db
        .insert(customers)
        .values({ authUserId: clientAuthId, name: 'Client Demo', email: clientEmail });
    }
  }

  console.log(`Seed OK — salon "demo" ready.`);
  console.log(`  Salon:  ${email} / ${password}`);
  console.log(`  Client: ${clientEmail} / ${clientPassword}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
