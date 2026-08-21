import { useMutation, useQuery } from '@tanstack/react-query';
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, LifeBuoy, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/ui/spinner';
import { accountApi, clearMeCache } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';
import { supabase } from '@/lib/supabase';

interface AccountSummary {
  email: string | null;
  roles: { salon: boolean; customer: boolean; worker: boolean };
  hasSubscription: boolean;
}

const SUPPORT_MAILTO =
  'mailto:contacto@korttes.com?subject=Ayuda%20korttes&body=%0A%0A—%0AEscríbenos%20tu%20consulta%20y%20te%20ayudamos.';

export const Route = createFileRoute('/cuenta')({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: '/login', search: { next: '/cuenta' } });
  },
  component: AccountPage,
});

function AccountPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [confirmation, setConfirmation] = useState('');
  const [showDelete, setShowDelete] = useState(false);

  const account = useQuery({
    queryKey: ['account-summary'],
    queryFn: () => accountApi<AccountSummary>(''),
  });

  const remove = useMutation({
    mutationFn: () =>
      accountApi<{ deleted: true }>('', {
        method: 'DELETE',
        body: JSON.stringify({ confirmation }),
      }),
    onSuccess: async () => {
      clearMeCache();
      await supabase.auth.signOut({ scope: 'local' });
      toast.success(tx('Tu cuenta se ha eliminado'));
      navigate({ to: '/', replace: true });
    },
    onError: () => toast.error(tx('No se ha podido eliminar la cuenta')),
  });

  if (account.isLoading) return <PageLoader />;
  const data = account.data;
  if (!data) return null;

  const fallback = data.roles.salon
    ? '/panel/settings'
    : data.roles.worker
      ? '/trabajador'
      : '/mis-reservas';
  const roles = [
    data.roles.salon ? t('Negocio') : null,
    data.roles.customer ? t('Cliente') : null,
    data.roles.worker ? t('Trabajador') : null,
  ].filter((role): role is string => Boolean(role));
  const matches = Boolean(
    data.email && confirmation.trim().toLowerCase() === data.email.toLowerCase(),
  );

  return (
    <main className="safe-top safe-bottom mx-auto min-h-svh w-full px-5 pb-10 md:max-w-md">
      <header className="flex items-center gap-3 py-4">
        <button
          type="button"
          aria-label={t('Volver')}
          onClick={() => navigate({ to: fallback })}
          className="flex size-10 items-center justify-center rounded-full border border-hairline bg-surface"
        >
          <ArrowLeft className="size-4.5" />
        </button>
        <h1 className="font-display text-2xl font-bold tracking-tight">
          {t('Cuenta y privacidad')}
        </h1>
      </header>

      <section className="mt-3 rounded-card border border-hairline bg-surface p-5 shadow-card">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-lime/20">
            <ShieldCheck className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="break-all text-[15px] font-medium">{data.email}</p>
            <p className="mt-1 text-sm text-muted">{t('Perfiles vinculados')}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {roles.map((role) => (
                <span
                  key={role}
                  className="rounded-full border border-hairline bg-paper-soft px-2.5 py-1 text-xs font-medium"
                >
                  {role}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <a
        href={SUPPORT_MAILTO}
        className="mt-4 flex min-h-14 items-center gap-3 rounded-card border border-hairline bg-surface px-4 py-3"
      >
        <span className="flex size-9 items-center justify-center rounded-xl bg-lime/20">
          <LifeBuoy className="size-4.5" />
        </span>
        <span className="flex-1 text-[15px] font-medium">{t('Ayuda y soporte')}</span>
      </a>

      <section className="mt-8 border-t border-hairline pt-6">
        <h2 className="font-display text-lg font-bold text-coral">{t('Eliminar cuenta')}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {t(
            'Eliminar tu cuenta es permanente. Se cerrará tu sesión y eliminaremos tus perfiles y datos personales.',
          )}
        </p>
        {data.roles.salon ? (
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {data.hasSubscription
              ? t(
                  'Tu suscripción se cancelará inmediatamente y tu página de reservas dejará de estar disponible.',
                )
              : t('Tu página de reservas dejará de estar disponible.')}
          </p>
        ) : null}
        {data.roles.customer ? (
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {t('Tus próximas citas se cancelarán y tus reservas anteriores quedarán anonimizadas.')}
          </p>
        ) : null}
        {data.roles.worker ? (
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {t('Dejarás de estar vinculado a tus salones.')}
          </p>
        ) : null}

        {!showDelete ? (
          <Button
            variant="outline"
            className="mt-5 w-full text-coral"
            onClick={() => setShowDelete(true)}
          >
            <Trash2 className="size-4" />
            {t('Quiero eliminar mi cuenta')}
          </Button>
        ) : (
          <div className="mt-5 rounded-card border border-coral/40 bg-coral-soft p-4">
            <label className="block text-sm font-medium" htmlFor="delete-confirmation">
              {t('Escribe tu correo para confirmar')}
            </label>
            <input
              id="delete-confirmation"
              type="email"
              inputMode="email"
              autoComplete="off"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              placeholder={data.email ?? ''}
              className="mt-2 h-12 w-full rounded-xl border border-hairline bg-surface px-3 text-base outline-none focus:border-coral"
            />
            <Button
              variant="danger"
              className="mt-3 w-full"
              disabled={!matches || remove.isPending}
              onClick={() => remove.mutate()}
            >
              {remove.isPending ? t('Eliminando…') : t('Eliminar mi cuenta')}
            </Button>
            <button
              type="button"
              className="mt-3 min-h-11 w-full text-sm font-medium text-muted"
              onClick={() => {
                setShowDelete(false);
                setConfirmation('');
              }}
            >
              {t('Cancelar')}
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
