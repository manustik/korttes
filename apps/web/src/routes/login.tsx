import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { AuthDivider } from '@/components/ui/auth-divider';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { GoogleSignInButton } from '@/components/ui/google-signin';
import { LangToggle } from '@/components/ui/lang-toggle';
import { clearMeCache, destinationAfterAuth } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { next?: string } => ({
    ...(typeof search.next === 'string' && search.next.startsWith('/')
      ? { next: search.next }
      : {}),
  }),
  beforeLoad: async ({ search }) => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;

    if (search.next) throw redirect({ to: search.next });

    let destination: Awaited<ReturnType<typeof destinationAfterAuth>>;
    try {
      destination = await destinationAfterAuth();
    } catch {
      // If role resolution is temporarily unavailable, keep the login screen
      // accessible instead of replacing it with a router error boundary.
      return;
    }
    throw redirect({ to: destination });
  },
  component: LoginPage,
});

function LoginPage() {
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
    try {
      navigate({ to: await destinationAfterAuth() });
    } catch {
      navigate({ to: '/acceso' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-svh w-full md:max-w-md flex-col px-6">
      <header className="flex items-center justify-between py-5">
        <Link to="/acceso" className="font-display text-2xl font-bold tracking-tight">
          korttes
        </Link>
        <LangToggle />
      </header>

      <section className="flex flex-1 flex-col justify-center pb-16">
        <h1 className="font-display text-4xl font-bold uppercase leading-[0.95] tracking-tight">
          {isWorker
            ? t('Accede como trabajador')
            : isClient
              ? t('Accede a tus reservas')
              : t('Accede a tu panel')}
        </h1>
        <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-4">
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
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Link
            to="/recuperar-contrasena"
            className="-mt-1 self-end text-sm font-semibold text-ink underline underline-offset-2"
          >
            {t('¿Has olvidado tu contraseña?')}
          </Link>
          <Button type="submit" size="lg" disabled={busy} className="mt-2">
            {busy ? t('Entrando…') : t('Entrar')}
          </Button>
        </form>
        <AuthDivider />
        <GoogleSignInButton next={next} />
        <p className="mt-6 text-center text-sm text-muted">
          {t('¿Aún no tienes cuenta?')}{' '}
          <Link
            to="/register"
            search={next ? { next } : undefined}
            className="font-bold text-ink underline underline-offset-2"
          >
            {t('Regístrate')}
          </Link>
        </p>
      </section>
    </main>
  );
}
