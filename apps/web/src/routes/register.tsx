import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { AuthDivider } from '@/components/ui/auth-divider';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { GoogleSignInButton } from '@/components/ui/google-signin';
import { LangToggle } from '@/components/ui/lang-toggle';
import { clearMeCache } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

// Account registration. Salon owners land on onboarding; clients (next=
// /mis-reservas) go straight to their bookings.
export const Route = createFileRoute('/register')({
  validateSearch: (search: Record<string, unknown>): { next?: string } => ({
    ...(typeof search.next === 'string' && search.next.startsWith('/')
      ? { next: search.next }
      : {}),
  }),
  component: RegisterPage,
});

function RegisterPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { next } = Route.useSearch();
  // The salon flow never passes ?next; any next means a client/worker context.
  const isWorker = next?.startsWith('/trabajador') ?? false;
  const isClient = Boolean(next) && !isWorker;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({ email, password });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    clearMeCache();
    // With email confirmation disabled there is a session right away;
    // otherwise tell the user to check their inbox.
    if (data.session) {
      navigate({ to: next ?? '/onboarding' });
    } else {
      toast.success(t('Revisa el teu correu'));
    }
  }

  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-svh w-full md:max-w-md flex-col px-6">
      <header className="flex items-center justify-between py-5">
        <Link to="/" className="font-display text-2xl font-bold tracking-tight">
          korttes
        </Link>
        <LangToggle />
      </header>

      <section className="flex flex-1 flex-col justify-center pb-16">
        <h1 className="font-display text-4xl font-bold uppercase leading-[0.95] tracking-tight">
          {t('Crea el teu compte')}
        </h1>
        <p className="mt-3 text-[15px] text-muted">
          {isWorker
            ? t('Crea el teu compte de treballador')
            : isClient
              ? t('Guarda i gestiona les teves cites')
              : t('Comença a rebre reserves en cinc minuts')}
        </p>
        <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-4">
          <Field
            label={t('Correu electrònic')}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            label={t('Contrasenya')}
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button type="submit" size="lg" disabled={busy} className="mt-2">
            {busy ? t('Creant…') : t('Crea el compte')}
          </Button>
        </form>
        <AuthDivider />
        <GoogleSignInButton next={next} />
        <p className="mt-6 text-center text-sm text-muted">
          {t('Ja tens compte?')}{' '}
          <Link
            to="/login"
            search={next ? { next } : undefined}
            className="font-bold text-ink underline underline-offset-2"
          >
            {t('Entra')}
          </Link>
        </p>
      </section>
    </main>
  );
}
