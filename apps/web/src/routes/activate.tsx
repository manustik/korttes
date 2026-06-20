import { useMutation, useQuery } from '@tanstack/react-query';
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { Check, LogOut, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { LangToggle } from '@/components/ui/lang-toggle';
import { PageLoader } from '@/components/ui/spinner';
import { billingApi, clearMeCache, getMe } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';
import { supabase } from '@/lib/supabase';
import { formatPrice } from '@/lib/utils';

interface BillingStatus {
  enabled: boolean;
  priceCents: number;
  status: 'none' | 'active' | 'past_due' | 'canceled';
}

interface CheckoutResponse {
  mock?: boolean;
  url?: string;
  fields?: Record<string, string>;
}

interface DiscountPreview {
  valid: boolean;
  code?: string;
  label?: string;
  finalCents?: number;
  durationMonths?: number | null;
}

export const Route = createFileRoute('/activate')({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: '/login' });
    const { salon } = await getMe();
    if (!salon) throw redirect({ to: '/onboarding' });
    if (salon.subscriptionStatus === 'active') throw redirect({ to: '/panel' });
  },
  component: ActivatePage,
});

/** Submit the Redsys hidden form (full redirect to the hosted page). */
function postToRedsys(url: string, fields: Record<string, string>) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = url;
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}

const FEATURES = [
  'Reserves online il·limitades',
  'Peluquers i serveis il·limitats',
  'Agenda i recordatoris per SMS',
  'El teu enllaç públic per reservar',
];

function ActivatePage() {
  const { t } = useI18n();
  const navigate = useNavigate();

  const [codeInput, setCodeInput] = useState('');
  const [discount, setDiscount] = useState<DiscountPreview | null>(null);

  const billingQuery = useQuery({
    queryKey: ['billing'],
    queryFn: () => billingApi<BillingStatus>(''),
  });

  const applyCode = useMutation({
    mutationFn: () =>
      billingApi<DiscountPreview>('/discount', {
        method: 'POST',
        body: JSON.stringify({ code: codeInput.trim() }),
      }),
    onSuccess: (res) => {
      if (res.valid) {
        setDiscount(res);
        toast.success(tx('Codi aplicat'));
      } else {
        toast.error(tx('Codi no vàlid'));
      }
    },
    onError: () => toast.error(tx('Codi no vàlid')),
  });

  const payMutation = useMutation({
    mutationFn: () =>
      billingApi<CheckoutResponse>('/checkout', {
        method: 'POST',
        body: JSON.stringify(discount?.code ? { code: discount.code } : {}),
      }),
    onSuccess: (res) => {
      if (res.url && res.fields) {
        postToRedsys(res.url, res.fields); // real Redsys gateway
        return;
      }
      // Mockup: activated directly.
      clearMeCache();
      toast.success(tx('Subscripció activada!'));
      navigate({ to: '/panel' });
    },
    onError: () => toast.error(tx('No s’ha pogut iniciar el pagament')),
  });

  async function signOut() {
    await supabase.auth.signOut();
    clearMeCache();
    navigate({ to: '/' });
  }

  if (billingQuery.isLoading) return <PageLoader />;
  const price = billingQuery.data?.priceCents ?? 1499;
  const pastDue = billingQuery.data?.status === 'past_due';

  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-svh w-full md:max-w-md flex-col px-6">
      <header className="flex items-center justify-between py-5">
        <span className="font-display text-2xl font-bold tracking-tight">korttes</span>
        <div className="flex items-center gap-2">
          <LangToggle />
          <button
            type="button"
            onClick={signOut}
            aria-label={t('Tanca la sessió')}
            className="flex size-9 items-center justify-center rounded-full border border-hairline text-muted hover:bg-paper-soft"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </header>

      <section className="flex flex-1 flex-col justify-center pb-10">
        <h1 className="font-display text-4xl font-bold uppercase leading-[0.95] tracking-tight">
          {pastDue ? t('Reactiva la subscripció') : t('Activa el teu compte')}
        </h1>
        <p className="mt-3 text-[15px] text-muted">
          {t('Un últim pas: activa la subscripció per començar a rebre reserves.')}
        </p>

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
          <p className="mt-1 text-sm text-muted">
            {t('Sense permanència. Cancel·la quan vulguis.')}
          </p>

          {/* Discount code */}
          {discount?.valid ? (
            <div className="mt-4 flex items-center justify-between gap-2 rounded-chip bg-lime/20 px-3 py-2 text-sm">
              <span className="min-w-0 truncate font-medium">
                {discount.code} · {discount.label}
                {discount.durationMonths
                  ? ` · ${discount.durationMonths} ${t('mesos')}`
                  : ` · ${t('per sempre')}`}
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
                placeholder={t('Codi de descompte')}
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
          disabled={payMutation.isPending}
          onClick={() => payMutation.mutate()}
        >
          {payMutation.isPending ? t('Redirigint…') : t('Pagar')}
        </Button>
      </footer>
    </main>
  );
}
