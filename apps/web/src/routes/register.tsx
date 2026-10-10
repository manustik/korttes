import { authContext, parseAuthSearch, signupReturnUrl } from '@korttes/shared';
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { AuthDivider } from '@/components/ui/auth-divider';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { GoogleSignInButton } from '@/components/ui/google-signin';
import { LangToggle } from '@/components/ui/lang-toggle';
import { PlanSelector } from '@/components/ui/plan-selector';
import { clearMeCache } from '@/lib/api';
import { authTarget } from '@/lib/auth-navigation';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

// Account registration. Salon owners land on onboarding; clients (next=
// /mis-reservas) go straight to their bookings.
export const Route = createFileRoute('/register')({
  validateSearch: parseAuthSearch,
  beforeLoad: async ({ search }) => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const target = await authTarget({
      ...search,
      ...(authContext(search.next) === 'business' ? { plan: search.plan ?? 'free' } : {}),
    });
    throw redirect(target);
  },
  component: RegisterPage,
});

function RegisterPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { next, plan } = Route.useSearch();
  const context = authContext(next);
  const isWorker = context === 'worker';
  const isClient = context === 'customer';
  const selectedPlan = plan ?? 'free';
  const authSearch = {
    ...(next ? { next } : {}),
    ...(context === 'business' ? { plan: selectedPlan } : {}),
  };
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!accepted) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: signupReturnUrl(window.location.origin, authSearch) },
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      clearMeCache();
      if (data.session) {
        await navigate(await authTarget(authSearch));
      } else {
        setAwaitingConfirmation(true);
        toast.success(t('Revisa tu correo'));
      }
    } catch {
      toast.error(t('No se ha podido continuar. Comprueba tu conexión y vuelve a intentarlo.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-svh w-full md:max-w-md flex-col pl-[max(1.5rem,env(safe-area-inset-left))] pr-[max(1.5rem,env(safe-area-inset-right))]">
      <header className="flex items-center justify-between py-5">
        <Link to="/acceso" className="font-display text-2xl font-bold tracking-tight">
          korttes
        </Link>
        <LangToggle />
      </header>

      <section className="flex flex-1 flex-col justify-center pb-16">
        <h1 className="font-display text-4xl font-bold uppercase leading-[0.95] tracking-tight">
          {t('Crea tu cuenta')}
        </h1>
        <p className="mt-3 text-[15px] text-muted">
          {isWorker
            ? t('Crea tu cuenta de trabajador')
            : isClient
              ? t('Guarda y gestiona tus citas')
              : t('Empieza a recibir reservas en cinco minutos')}
        </p>
        {context === 'business' && (
          <PlanSelector
            value={selectedPlan}
            disabled={busy}
            onChange={(plan) =>
              navigate({
                to: '/register',
                search: { ...(next ? { next } : {}), plan },
                replace: true,
              })
            }
          />
        )}
        {awaitingConfirmation && (
          <p
            role="status"
            className="mt-4 rounded-card border border-hairline bg-lime/10 p-4 text-sm"
          >
            {t(
              context === 'business'
                ? 'Revisa tu correo para confirmar la cuenta. Al volver conservaremos el plan que has elegido.'
                : 'Revisa tu correo para confirmar la cuenta y continuar.',
            )}
          </p>
        )}
        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4">
          <Field
            label={t('Correo electrónico')}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            label={t('Contraseña')}
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <label className="flex items-start gap-2.5 text-sm text-muted">
            <input
              type="checkbox"
              required
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-lime"
            />
            <span>
              {t('He leído y acepto los')}{' '}
              <Link
                to="/legal/$doc"
                params={{ doc: 'terminos' }}
                className="font-semibold text-ink underline underline-offset-2"
              >
                {t('Términos')}
              </Link>{' '}
              {t('y la')}{' '}
              <Link
                to="/legal/$doc"
                params={{ doc: 'privacidad' }}
                className="font-semibold text-ink underline underline-offset-2"
              >
                {t('Política de privacidad')}
              </Link>
            </span>
          </label>
          <Button type="submit" size="lg" disabled={busy || !accepted} className="mt-2">
            {busy ? t('Creando…') : t('Crear la cuenta')}
          </Button>
        </form>
        <AuthDivider />
        <GoogleSignInButton next={next} plan={context === 'business' ? selectedPlan : undefined} />
        <p className="mt-3 text-center text-xs text-muted">
          {t('Al continuar con Google aceptas los Términos y la Política de privacidad.')}
        </p>
        <p className="mt-6 text-center text-sm text-muted">
          {t('¿Ya tienes cuenta?')}{' '}
          <Link
            to="/login"
            search={authSearch}
            className="font-bold text-ink underline underline-offset-2"
          >
            {t('Entrar')}
          </Link>
        </p>
      </section>
    </main>
  );
}
