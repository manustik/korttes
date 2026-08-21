import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { type FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';
import { supabase } from '@/lib/supabase';

export const Route = createFileRoute('/nueva-contrasena')({
  component: NewPasswordPage,
});

function NewPasswordPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setReady(Boolean(data.session)));
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password.length < 8 || password !== confirm) {
      toast.error(tx('Las contraseñas no coinciden o son demasiado cortas'));
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error(tx('No se ha podido cambiar la contraseña'));
      return;
    }
    toast.success(tx('Contraseña actualizada'));
    navigate({ to: '/login', replace: true });
  }

  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-svh w-full md:max-w-md flex-col justify-center px-6">
      <h1 className="font-display text-4xl font-bold uppercase leading-[0.95] tracking-tight">
        {t('Nueva contraseña')}
      </h1>
      {!ready ? (
        <p className="mt-5 text-sm text-muted">
          {t('Abre esta pantalla desde el enlace recibido por correo.')}
        </p>
      ) : (
        <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
          <Field
            label={t('Contraseña nueva')}
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Field
            label={t('Repite la contraseña')}
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
          <Button type="submit" size="lg" disabled={busy}>
            {busy ? t('Guardando…') : t('Guardar contraseña')}
          </Button>
        </form>
      )}
    </main>
  );
}
