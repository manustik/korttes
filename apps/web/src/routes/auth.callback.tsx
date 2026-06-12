import { createFileRoute, useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';
import { PageLoader } from '@/components/ui/spinner';
import { supabase } from '@/lib/supabase';

export const Route = createFileRoute('/auth/callback')({
  validateSearch: (search: Record<string, unknown>): { next?: string } => ({
    ...(typeof search.next === 'string' && search.next.startsWith('/')
      ? { next: search.next }
      : {}),
  }),
  component: AuthCallbackPage,
});

/**
 * OAuth landing page: supabase-js parses the tokens from the URL hash on
 * load (detectSessionInUrl); we just wait for the session and move on.
 */
function AuthCallbackPage() {
  const { next } = Route.useSearch();
  const router = useRouter();

  useEffect(() => {
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      router.history.replace(next ?? '/my');
    };
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) go();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) go();
    });
    const timeout = setTimeout(() => {
      if (!done) router.history.replace('/login');
    }, 8000);
    return () => {
      sub.subscription.unsubscribe();
      clearTimeout(timeout);
    };
  }, [next, router]);

  return <PageLoader />;
}
