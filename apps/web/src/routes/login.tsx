import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { LangToggle } from '@/components/ui/lang-toggle';
import { clearMeCache, clearSalonSignup, getMe, isSalonSignup } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { next?: string } => ({
    ...(typeof search.next === 'string' && search.next.startsWith('/')
      ? { next: search.next }
      : {}),
  }),
  component: LoginPage,
});

function LoginPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { next } = Route.useSearch();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setBusy(false);
      toast.error(error.message);
      return;
    }
    clearMeCache();
    if (next) {
      navigate({ to: next });
      return;
    }
    // Route by account type. Only salon sign-ups (marked intent) go to the
    // salon onboarding; everyone else with no salon is a client → /my.
    try {
      const { salon } = await getMe();
      if (salon) {
        navigate({ to: '/panel' });
      } else if (isSalonSignup()) {
        navigate({ to: '/onboarding' });
      } else {
        clearSalonSignup();
        navigate({ to: '/my' });
      }
    } catch {
      navigate({ to: '/my' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-svh max-w-md flex-col px-6">
      <header className="flex items-center justify-between py-5">
        <Link to="/" className="font-display text-2xl font-bold tracking-tight">
          korttes
        </Link>
        <LangToggle />
      </header>

      <section className="flex flex-1 flex-col justify-center pb-16">
        <h1 className="font-display text-4xl font-bold uppercase leading-[0.95] tracking-tight">
          {t('Accedeix al teu panell')}
        </h1>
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
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button type="submit" size="lg" disabled={busy} className="mt-2">
            {busy ? t('Entrant…') : t('Entra')}
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-muted">
          {t('Encara no tens compte?')}{' '}
          <Link to="/register" className="font-bold text-ink underline underline-offset-2">
            {t("Registra't")}
          </Link>
        </p>
      </section>
    </main>
  );
}
