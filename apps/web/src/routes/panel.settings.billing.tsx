import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ChevronRight, CreditCard, Receipt } from 'lucide-react';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from '@/components/panel/settings-header';
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/ui/spinner';
import { billingApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import { cn, formatPrice } from '@/lib/utils';

interface BillingStatus {
  enabled: boolean;
  provider: 'stripe' | 'mock';
  priceCents: number;
  status: 'none' | 'active' | 'past_due' | 'canceled';
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  hasStripeSubscription: boolean;
  card: { brand: string | null; last4: string | null } | null;
}

interface StripeCheckout {
  url: string;
  provider: 'stripe';
}

export const Route = createFileRoute('/panel/settings/billing')({
  validateSearch: (search: Record<string, unknown>): { paid?: string; checkout?: string } => ({
    ...(typeof search.paid === 'string' ? { paid: search.paid } : {}),
    ...(typeof search.checkout === 'string' ? { checkout: search.checkout } : {}),
  }),
  component: BillingPage,
});

function BillingPage() {
  const { t } = useI18n();
  const { paid, checkout } = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();

  const billingQuery = useQuery({
    queryKey: ['billing'],
    queryFn: () => billingApi<BillingStatus>(''),
    // Stripe activates asynchronously via its signed webhook; poll briefly after return.
    refetchInterval: paid === '1' || checkout === 'success' ? 2000 : false,
  });

  // Feedback on return from the hosted checkout.
  useEffect(() => {
    if (paid === '1') toast.success(tx('Pago recibido, activando la suscripción…'));
    if (paid === '0') toast.error(tx('El pago no se ha completado'));
    if (checkout === 'success') toast.success(tx('Pago recibido, activando la suscripción…'));
    if (checkout === 'cancelled') toast.error(tx('El pago no se ha completado'));
    if (paid || checkout) {
      const timer = setTimeout(() => navigate({ search: {}, replace: true }), 8000);
      return () => clearTimeout(timer);
    }
  }, [paid, checkout, navigate]);

  const checkoutMutation = useMutation({
    mutationFn: () => billingApi<StripeCheckout>('/checkout', { method: 'POST' }),
    onSuccess: ({ url }) => window.location.assign(url),
    onError: () => toast.error(tx('No se ha podido iniciar el pago')),
  });

  const cancelMutation = useMutation({
    mutationFn: () => billingApi('/cancel', { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['billing'] });
      toast.success(tx('Suscripción cancelada'));
    },
    onError: () => toast.error(tx('Ha habido un error')),
  });

  const portalMutation = useMutation({
    mutationFn: () => billingApi<{ url: string }>('/portal', { method: 'POST' }),
    onSuccess: ({ url }) => window.location.assign(url),
    onError: () => toast.error(tx('No se ha podido abrir la gestión del pago')),
  });

  if (billingQuery.isLoading) {
    return (
      <main className="safe-top px-5">
        <SettingsHeader title={t('Suscripción')} />
        <PageLoader />
      </main>
    );
  }

  const b = billingQuery.data;
  const periodEnd = b?.currentPeriodEnd
    ? new Intl.DateTimeFormat(currentLocale(), {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date(b.currentPeriodEnd))
    : null;

  const STATUS_BADGE: Record<BillingStatus['status'], { label: string; cls: string }> = {
    active: { label: t('Activa'), cls: 'bg-lime text-on-lime' },
    past_due: { label: t('Pago pendiente'), cls: 'bg-danger-soft text-danger' },
    canceled: { label: t('Cancelada'), cls: 'bg-paper-soft text-muted' },
    none: { label: t('Sin suscripción'), cls: 'bg-paper-soft text-muted' },
  };

  return (
    <main className="safe-top px-5 pb-8">
      <SettingsHeader title={t('Suscripción')} />

      {b && !b.enabled ? (
        <p className="rounded-card border border-dashed border-hairline py-10 text-center text-[15px] text-muted">
          {t('Los pagos aún no están configurados')}
        </p>
      ) : b ? (
        <div className="flex flex-col gap-5">
          <div className="rounded-card border border-hairline bg-surface p-5 shadow-card">
            <div className="flex items-baseline justify-between">
              <span className="font-display text-3xl font-bold tracking-tight">
                {formatPrice(b.priceCents)}
              </span>
              <span className="text-sm text-muted">{t('/mes')}</span>
            </div>
            <p className="mt-1 text-sm text-muted">
              {t('Peluqueros y reservas ilimitados, recordatorios incluidos')}
            </p>
            <div className="mt-4 flex items-center gap-2">
              <span
                className={cn(
                  'rounded-full px-2.5 py-1 text-xs font-semibold',
                  STATUS_BADGE[b.status].cls,
                )}
              >
                {STATUS_BADGE[b.status].label}
              </span>
              {b.card?.last4 ? (
                <span className="flex items-center gap-1 text-xs text-muted">
                  <CreditCard className="size-3.5" />
                  ···· {b.card.last4}
                </span>
              ) : null}
            </div>
            {periodEnd ? (
              <p className="mt-3 text-sm text-muted">
                {b.status === 'canceled' || b.cancelAtPeriodEnd
                  ? `${t('Acceso hasta el')} ${periodEnd}`
                  : `${t('Próximo cobro')}: ${periodEnd}`}
              </p>
            ) : null}
          </div>

          {b.status === 'active' || (b.status === 'past_due' && b.hasStripeSubscription) ? (
            <div className="flex flex-col gap-3">
              {b.provider === 'stripe' ? (
                <Button
                  variant="outline"
                  disabled={portalMutation.isPending}
                  onClick={() => portalMutation.mutate()}
                >
                  {t('Gestionar pago y facturas')}
                </Button>
              ) : null}
              {b.status === 'active' && !b.cancelAtPeriodEnd ? (
                <Button
                  variant="danger"
                  disabled={cancelMutation.isPending}
                  onClick={() => {
                    if (window.confirm(tx('¿Seguro que quieres cancelar la suscripción?'))) {
                      cancelMutation.mutate();
                    }
                  }}
                >
                  {t('Cancelar la suscripción')}
                </Button>
              ) : b.cancelAtPeriodEnd ? (
                <p className="text-center text-sm text-muted">
                  {t(
                    'La renovación está cancelada. Mantendrás el acceso hasta el final del periodo.',
                  )}
                </p>
              ) : null}
            </div>
          ) : (
            <Button
              size="lg"
              disabled={checkoutMutation.isPending}
              onClick={() => checkoutMutation.mutate()}
            >
              {checkoutMutation.isPending
                ? t('Redirigiendo…')
                : b.status === 'past_due'
                  ? t('Actualizar el pago')
                  : t('Suscríbete')}
            </Button>
          )}
        </div>
      ) : null}

      <Link
        to="/panel/settings/billing-info"
        className="mt-5 flex min-h-14 items-center gap-3 rounded-card border border-hairline bg-surface px-4 py-3 transition-colors hover:bg-paper-soft"
      >
        <span className="flex size-9 items-center justify-center rounded-xl bg-lime/20 text-ink">
          <Receipt className="size-4.5" />
        </span>
        <span className="flex-1 text-[15px] font-medium">{t('Datos de facturación')}</span>
        <ChevronRight className="size-4 text-muted" />
      </Link>
    </main>
  );
}
