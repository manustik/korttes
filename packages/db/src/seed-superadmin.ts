import { createClient } from '@supabase/supabase-js';

/**
 * Creates the single superadmin auth user (no salon row). Idempotent. The
 * superadmin gate is email-based (SUPERADMIN_EMAIL), so this account only needs
 * to exist in Supabase Auth — it owns no `salons` row on purpose.
 *
 *   pnpm db:seed:superadmin
 */
async function main() {
  const url = process.env.VITE_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  const email = process.env.SUPERADMIN_EMAIL;
  const password = process.env.SUPERADMIN_PASSWORD;
  if (!url || !secretKey) throw new Error('VITE_SUPABASE_URL and SUPABASE_SECRET_KEY are required');
  if (!email || !password) throw new Error('SUPERADMIN_EMAIL and SUPERADMIN_PASSWORD are required');

  const supabase = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const created = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.data.user) {
    console.log(`Superadmin created: ${email}`);
  } else {
    const { data, error } = await supabase.auth.admin.listUsers();
    if (error) throw error;
    const existing = data.users.find((u) => u.email === email);
    if (!existing) throw created.error ?? new Error('Could not create or find superadmin');
    // Reset the password so the known credentials always work.
    await supabase.auth.admin.updateUserById(existing.id, { password });
    console.log(`Superadmin already existed: ${email} (password reset)`);
  }
  console.log(`Login: ${email} (password from SUPERADMIN_PASSWORD)`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
