import { parseAuthSearch, signupReturnUrl } from '@korttes/shared';
import { createFileRoute, Link } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { LangToggle } from '@/components/ui/lang-toggle';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';
import { supabase } from '@/lib/supabase';

export const Route = createFileRoute('/recuperar-contrasena')({
  validateSearch: parseAuthSearch,
  component: RecoverPasswordPage,
});

function RecoverPasswordPage() {
  const { t } = useI18n();
  const search = Route.useSearch();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: signupReturnUrl(window.location.origin, search, '/nueva-contrasena'),
    });
    setBusy(false);
    if (error) {
      toast.error(tx('No se ha podido enviar el enlace'));
      return;
    }
    setSent(true);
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
          {t('Recupera tu contraseña')}
        </h1>
        {sent ? (
          <div className="mt-8 rounded-card border border-hairline bg-surface p-5">
            <p className="font-medium">{t('Revisa tu correo')}</p>
            <p className="mt-2 text-sm text-muted">
              {t(
                'Si existe una cuenta con ese correo, recibirás un enlace para cambiar la contraseña.',
              )}
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
            <Field
              label={t('Correo electrónico')}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <Button type="submit" size="lg" disabled={busy}>
              {busy ? t('Enviando…') : t('Enviar enlace')}
            </Button>
          </form>
        )}
        <Link
          to="/login"
          search={search}
          className="mt-6 text-center text-sm font-semibold underline underline-offset-2"
        >
          {t('Volver a iniciar sesión')}
        </Link>
      </section>
    </main>
  );
}
