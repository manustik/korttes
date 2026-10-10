import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { Check, LogOut, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { LangToggle } from '@/components/ui/lang-toggle';
import { PageLoader } from '@/components/ui/spinner';
import {
  billingApi,
  clearMeCache,
  destinationAfterAuth,
  getMe,
  hasActiveSubscription,
} from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';
import { supabase } from '@/lib/supabase';
import { formatPrice } from '@/lib/utils';

interface BillingStatus {
  enabled: boolean;
  priceCents: number;
  status: 'none' | 'active' | 'past_due' | 'canceled';
  suspended: boolean;
  plan: 'free' | 'pro';
  hasStripeSubscription: boolean;
  provider: 'stripe' | 'mock';
}

interface CheckoutResponse {
  mock?: boolean;
  url?: string;
  provider?: 'stripe';
}

interface DiscountPreview {
  valid: boolean;
  code?: string;
  label?: string;
  finalCents?: number;
  durationMonths?: number | null;
}

export const Route = createFileRoute('/activate')({
  validateSearch: (search: Record<string, unknown>): { checkout?: string } => ({
    ...(typeof search.checkout === 'string' ? { checkout: search.checkout } : {}),
  }),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: '/login', search: { next: '/activate', plan: 'pro' } });
    const { salon } = await getMe();
    if (!salon) {
      const to = await destinationAfterAuth('pro');
      throw redirect({ to, ...(to === '/onboarding' ? { search: { plan: 'pro' } } : {}) });
    }
    if (hasActiveSubscription(salon)) throw redirect({ to: '/panel' });
  },
  component: ActivatePage,
});

const FEATURES = [
  'Reservas online ilimitadas',
  'Peluqueros y servicios ilimitados',
  'Agenda y recordatorios automáticos',
  'Tu enlace público para reservar',
  'CRM, fidelización y estadísticas avanzadas',
];

function ActivatePage() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { checkout } = Route.useSearch();

  const [codeInput, setCodeInput] = useState('');
  const [discount, setDiscount] = useState<DiscountPreview | null>(null);
  const [referralInput, setReferralInput] = useState('');

  // Prefill the referral code captured from an invite link (?ref= on the landing).
  useEffect(() => {
    const ref = localStorage.getItem('korttes.ref');
    if (ref) setReferralInput(ref);
  }, []);

  const billingQuery = useQuery({
    queryKey: ['billing'],
    queryFn: () => billingApi<BillingStatus>(''),
    refetchInterval: checkout === 'success' ? 1500 : false,
  });

  useEffect(() => {
    if (checkout === 'cancelled') toast.error(tx('El pago no se ha completado'));
  }, [checkout]);

  useEffect(() => {
    if (checkout !== 'success' || billingQuery.data?.plan !== 'pro') return;
    clearMeCache();
    queryClient.invalidateQueries({ queryKey: ['salon-plan'] });
    toast.success(tx('¡Suscripción activada!'));
    navigate({ to: '/panel', replace: true });
  }, [checkout, billingQuery.data?.plan, navigate, queryClient]);

  const applyCode = useMutation({
    mutationFn: () =>
      billingApi<DiscountPreview>('/discount', {
        method: 'POST',
        body: JSON.stringify({ code: codeInput.trim() }),
      }),
    onSuccess: (res) => {
      if (res.valid) {
        setDiscount(res);
        toast.success(tx('Código aplicado'));
      } else {
        toast.error(tx('Código no válido'));
      }
    },
    onError: () => toast.error(tx('Código no válido')),
  });

  const payMutation = useMutation({
    mutationFn: () =>
      billingApi<CheckoutResponse>('/checkout', {
        method: 'POST',
        body: JSON.stringify({
          ...(discount?.code ? { code: discount.code } : {}),
          ...(referralInput.trim() ? { referralCode: referralInput.trim() } : {}),
        }),
      }),
    onSuccess: (res) => {
      if (res.url) {
        window.location.assign(res.url);
        return;
      }
      if (res.mock !== true) {
        toast.error(tx('No se ha podido iniciar el pago'));
        return;
      }
      // Only the explicit development response activates immediately.
      clearMeCache();
      queryClient.invalidateQueries({ queryKey: ['billing'] });
      queryClient.invalidateQueries({ queryKey: ['salon-plan'] });
      toast.success(tx('¡Suscripción activada!'));
      navigate({ to: '/panel' });
    },
    onError: () => toast.error(tx('No se ha podido iniciar el pago')),
  });

  const portalMutation = useMutation({
    mutationFn: () => billingApi<{ url: string }>('/portal', { method: 'POST' }),
    onSuccess: ({ url }) => window.location.assign(url),
    onError: () => toast.error(tx('No se ha podido abrir la gestión del pago')),
  });

  async function signOut() {
    await supabase.auth.signOut();
    clearMeCache();
    navigate({ to: '/acceso' });
  }

  if (billingQuery.isLoading) return <PageLoader />;
  const price = billingQuery.data?.priceCents ?? 1699;
  const pastDue = billingQuery.data?.status === 'past_due';
  const manageExisting =
    billingQuery.data?.hasStripeSubscription && (pastDue || billingQuery.data.status === 'active');
  const waitingForPayment = checkout === 'success' && billingQuery.data?.plan !== 'pro';

  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-svh w-full md:max-w-md flex-col pl-[max(1.5rem,env(safe-area-inset-left))] pr-[max(1.5rem,env(safe-area-inset-right))]">
      <header className="flex items-center justify-between py-5">
        <span className="font-display text-2xl font-bold tracking-tight">korttes</span>
        <div className="flex items-center gap-2">
          <LangToggle />
          <button
            type="button"
            onClick={signOut}
            aria-label={t('Cerrar sesión')}
            className="flex size-9 items-center justify-center rounded-full border border-hairline text-muted hover:bg-paper-soft"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </header>

      <section className="flex flex-1 flex-col justify-center pb-10">
        <h1 className="font-display text-4xl font-bold uppercase leading-[0.95] tracking-tight">
          {pastDue ? t('Reactiva la suscripción') : t('Pasa a Korttes Pro')}
        </h1>
        <p className="mt-3 text-[15px] text-muted">
          {t('Más citas, gestión de equipo y todas las herramientas para tu negocio.')}
        </p>
        {billingQuery.isError && (
          <div role="alert" className="mt-4 rounded-card border border-coral p-4 text-sm">
            <p>
              {t('No se han podido cargar los datos. Comprueba tu conexión y vuelve a intentarlo.')}
            </p>
            <Button variant="outline" className="mt-3" onClick={() => billingQuery.refetch()}>
              {t('Reintentar')}
            </Button>
          </div>
        )}
        {waitingForPayment && (
          <p role="status" className="mt-4 rounded-card bg-lime/15 p-4 text-sm">
            {t(
              'Estamos confirmando tu suscripción. Pro se activará cuando Stripe confirme el pago. Puedes seguir usando Gratis mientras tanto.',
            )}
          </p>
        )}
        {billingQuery.data && !billingQuery.data.enabled && (
          <p role="alert" className="mt-4 text-sm text-coral">
            {t('Los pagos aún no están configurados')}
          </p>
        )}

        {/* Price + description card */}
        <div className="mt-8 rounded-card border border-hairline bg-surface p-6 shadow-card">
          <div className="flex items-baseline gap-2">
            {discount?.finalCents != null ? (
              <>
                <span className="font-display text-5xl font-bold tracking-tight">
                  {formatPrice(discount.finalCents)}
                </span>
                <span className="text-lg text-muted line-through">{formatPrice(price)}</span>
              </>
            ) : (
              <span className="font-display text-5xl font-bold tracking-tight">
                {formatPrice(price)}
              </span>
            )}
            <span className="text-muted">{t('/mes')}</span>
          </div>
          <p className="mt-1 text-sm text-muted">{t('Sin permanencia. Cancela cuando quieras.')}</p>
          <p className="mt-3 text-sm text-muted">
            {discount?.valid && discount.durationMonths
              ? `${t('Precio promocional durante')} ${discount.durationMonths} ${t('meses')}. ${t('Después')}: ${formatPrice(price)}${t('/mes')}. ${t('Renovación automática. Se solicitará una tarjeta, incluso si el primer mes es gratis.')}`
              : t(
                  'Renovación mensual automática. Confirma el precio y las condiciones en Stripe antes de suscribirte.',
                )}
          </p>

          {/* Discount code */}
          {discount?.valid ? (
            <div className="mt-4 flex items-center justify-between gap-2 rounded-chip bg-lime/20 px-3 py-2 text-sm">
              <span className="min-w-0 truncate font-medium">
                {discount.code} · {discount.label}
                {discount.durationMonths
                  ? ` · ${discount.durationMonths} ${t('meses')}`
                  : ` · ${t('para siempre')}`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setDiscount(null);
                  setCodeInput('');
                }}
                className="shrink-0 text-muted hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>
          ) : (
            <div className="mt-4 flex gap-2">
              <input
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder={t('Código de descuento')}
                className="h-10 min-w-0 flex-1 rounded-chip border border-hairline bg-surface px-3 text-sm outline-none focus:border-ink"
              />
              <Button
                size="sm"
                variant="outline"
                className="shrink-0"
                disabled={applyCode.isPending || codeInput.trim().length < 3}
                onClick={() => applyCode.mutate()}
              >
                {t('Aplicar')}
              </Button>
            </div>
          )}

          {/* Referral code (a different salon's code → they get a free month). */}
          <input
            value={referralInput}
            onChange={(e) => setReferralInput(e.target.value.toUpperCase())}
            placeholder={t('¿Te han invitado? Código')}
            className="mt-2 h-10 w-full rounded-chip border border-hairline bg-surface px-3 text-sm outline-none focus:border-ink"
          />

          <ul className="mt-5 flex flex-col gap-2.5">
            {FEATURES.map((f) => (
              <li key={f} className="flex items-center gap-2.5 text-[15px]">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-lime text-on-lime">
                  <Check className="size-3.5" strokeWidth={3} />
                </span>
                {t(f)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <footer className="sticky bottom-0 bg-paper pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <Button
          size="lg"
          className="w-full"
          disabled={
            payMutation.isPending ||
            portalMutation.isPending ||
            billingQuery.isError ||
            !billingQuery.data?.enabled ||
            billingQuery.data.suspended ||
            waitingForPayment
          }
          onClick={() => (manageExisting ? portalMutation.mutate() : payMutation.mutate())}
        >
          {payMutation.isPending || portalMutation.isPending
            ? t('Redirigiendo…')
            : manageExisting
              ? t('Gestionar pago y facturas')
              : t('Continuar con Stripe')}
        </Button>
        {!billingQuery.data?.suspended ? (
          <Link to="/panel" className="mt-3 block py-2 text-center text-sm font-semibold underline">
            {t('Continuar con Gratis')}
          </Link>
        ) : (
          <p className="mt-3 text-sm text-coral">
            {t('Tu cuenta está suspendida. Contacta con soporte.')}
          </p>
        )}
      </footer>
    </main>
  );
}
