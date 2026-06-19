import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { LangToggle } from '@/components/ui/lang-toggle';
import { clearMeCache, markSalonSignup } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

// This is the SALON owner registration. Clients never come here — they get an
// account via Google on the booking-confirmation screen and land on /my.
export const Route = createFileRoute('/register')({
  component: RegisterPage,
});

function RegisterPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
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
    // Mark salon-owner intent so onboarding is reachable (also after an
    // email-confirmation login).
    markSalonSignup();
    clearMeCache();
    // With email confirmation disabled there is a session right away;
    // otherwise tell the user to check their inbox.
    if (data.session) {
      navigate({ to: '/onboarding' });
    } else {
      toast.success(t('Revisa el teu correu'));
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
          {t('Crea el teu compte')}
        </h1>
        <p className="mt-3 text-[15px] text-muted">
          {t('Comença a rebre reserves en cinc minuts')}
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
        <p className="mt-6 text-center text-sm text-muted">
          {t('Ja tens compte?')}{' '}
          <Link to="/login" className="font-bold text-ink underline underline-offset-2">
            {t('Entra')}
          </Link>
        </p>
      </section>
    </main>
  );
}
