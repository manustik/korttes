import { createFileRoute, redirect } from '@tanstack/react-router';
import { destinationAfterAuth } from '@/lib/api';
import { supabase } from '@/lib/supabase';

/**
 * PWA launch route. Installed apps always start here so an existing Supabase
 * session is restored before choosing the correct product area.
 */
export const Route = createFileRoute('/app')({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: '/acceso' });

    let destination: Awaited<ReturnType<typeof destinationAfterAuth>>;
    try {
      destination = await destinationAfterAuth();
    } catch {
      throw redirect({ to: '/acceso' });
    }
    throw redirect({ to: destination });
  },
});
