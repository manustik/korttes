import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ChevronLeft, Copy, Gift, ShieldAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { eur } from '@/components/superadmin/ui';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import { cn } from '@/lib/utils';

interface ClientDetail {
  client: {
    id: string;
    customerId: string | null;
    name: string;
    email: string | null;
    phone: string | null;
    birthday: string | null;
    preferences: string | null;
    allergies: string | null;
    styleNotes: string | null;
    internalNotes: string;
    referralCode: string;
    referredByCode: string | null;
    marketingConsent: boolean;
  };
  history: {
    id: string;
    startsAt: string;
    status: 'confirmed' | 'cancelled' | 'no_show' | 'completed';
    source: string;
    serviceName: string;
    stylistName: string;
    priceCents: number;
    cancellationReason: string | null;
  }[];
  sanctions: {
    id: string;
    action: 'warning' | 'blocked' | 'unblocked';
    reason: string | null;
    actor: string;
    createdAt: string;
  }[];
  entitlements: {
    id: string;
    status: string;
    unitsRemaining: number | null;
    balanceCents: number | null;
    startsAt: string;
    endsAt: string | null;
    offerName: string;
    offerKind: 'pack' | 'membership' | 'gift_card';
  }[];
  risk: {
    class: 'new' | 'regular' | 'risk';
    score: number;
    completed: number;
    noShows: number;
    cancellations: number;
    isBlocked: boolean;
  };
}

interface LoyaltyProgress {
  program: { id: string; name: string; reward: string; threshold: number; metric: string };
  value: number;
  available: number;
}

interface Offer {
  id: string;
  name: string;
  kind: 'pack' | 'membership' | 'gift_card';
  priceCents: number;
  isActive: boolean;
}

export const Route = createFileRoute('/panel/clients/$id')({ component: ClientDetailPage });

function Stat({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="rounded-card border border-hairline bg-surface p-3 text-center">
      <p className="font-display text-xl font-bold tabular-nums">{value}</p>
      <p className="mt-0.5 text-xs text-muted">{label}</p>
    </div>
  );
}

function ClientDetailPage() {
  const { t } = useI18n();
  const { id } = Route.useParams();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['crm-client', id],
    queryFn: () => adminApi<ClientDetail>(`/crm/clients/${id}`),
  });
  const loyaltyQuery = useQuery({
    queryKey: ['crm-client-loyalty', id],
    queryFn: () => adminApi<{ progress: LoyaltyProgress[] }>(`/crm/clients/${id}/loyalty`),
  });
  const offersQuery = useQuery({
    queryKey: ['crm-offers'],
    queryFn: () => adminApi<{ offers: Offer[] }>('/crm/offers'),
  });
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    birthday: '',
    preferences: '',
    allergies: '',
    styleNotes: '',
    internalNotes: '',
    marketingConsent: false,
  });
  const [balanceTarget, setBalanceTarget] = useState<ClientDetail['entitlements'][number] | null>(
    null,
  );
  const [balanceAmount, setBalanceAmount] = useState('');
  useEffect(() => {
    if (!query.data) return;
    const client = query.data.client;
    setForm({
      name: client.name,
      email: client.email ?? '',
      phone: client.phone ?? '',
      birthday: client.birthday ?? '',
      preferences: client.preferences ?? '',
      allergies: client.allergies ?? '',
      styleNotes: client.styleNotes ?? '',
      internalNotes: client.internalNotes,
      marketingConsent: client.marketingConsent,
    });
  }, [query.data]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['crm-client', id] });
  const saveMutation = useMutation({
    mutationFn: () =>
      adminApi(`/crm/clients/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...form,
          email: form.email.trim() || null,
          phone: form.phone.trim() || null,
          birthday: form.birthday || null,
          preferences: form.preferences.trim() || null,
          allergies: form.allergies.trim() || null,
          styleNotes: form.styleNotes.trim() || null,
        }),
      }),
    onSuccess: () => {
      invalidate();
      toast.success(tx('Cambios guardados'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  const blockMutation = useMutation({
    mutationFn: (blocked: boolean) =>
      blocked
        ? adminApi(`/client-blocks/${id}`, { method: 'DELETE' })
        : adminApi('/client-blocks', {
            method: 'POST',
            body: JSON.stringify({ salonClientId: id, reason: 'Bloqueo manual' }),
          }),
    onSuccess: invalidate,
  });
  const redeemMutation = useMutation({
    mutationFn: (programId: string) =>
      adminApi(`/crm/loyalty-programs/${programId}/redeem`, {
        method: 'POST',
        body: JSON.stringify({ salonClientId: id }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm-client-loyalty', id] });
      toast.success(tx('Recompensa entregada'));
    },
  });
  const issueOfferMutation = useMutation({
    mutationFn: (offerId: string) =>
      adminApi(`/crm/offers/${offerId}/issue`, {
        method: 'POST',
        body: JSON.stringify({ salonClientId: id }),
      }),
    onSuccess: () => {
      invalidate();
      toast.success(tx('Beneficio asignado'));
    },
  });
  const useEntitlementMutation = useMutation({
    mutationFn: ({
      id: entitlementId,
      units,
      amountCents,
    }: {
      id: string;
      units: number;
      amountCents: number;
    }) =>
      adminApi(`/crm/entitlements/${entitlementId}/use`, {
        method: 'POST',
        body: JSON.stringify({ units, amountCents }),
      }),
    onSuccess: () => {
      invalidate();
      setBalanceTarget(null);
      setBalanceAmount('');
      toast.success(tx('Uso registrado'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  if (query.isLoading) return <PageLoader />;
  const detail = query.data;
  if (!detail) return null;
  const spentCents = detail.history
    .filter(
      (booking) =>
        booking.status === 'completed' ||
        (booking.status === 'confirmed' && new Date(booking.startsAt) < new Date()),
    )
    .reduce((sum, booking) => sum + booking.priceCents, 0);

  return (
    <main className="safe-top px-5 pb-10">
      <header className="flex items-center gap-2 py-4">
        <Link
          to="/panel/clients"
          className="-ml-2 flex size-10 items-center justify-center rounded-full hover:bg-paper-soft"
          aria-label={t('Atrás')}
        >
          <ChevronLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-2xl font-bold tracking-tight">
            {detail.client.name}
          </h1>
          <p className="text-sm text-muted">
            {detail.risk.class === 'risk' ? t('Cliente con riesgo') : t('Ficha de cliente')}
          </p>
        </div>
        <span
          className={cn(
            'rounded-full px-3 py-1 text-xs font-bold',
            detail.risk.score >= 35 ? 'bg-coral-soft text-coral' : 'bg-lime/20 text-ink',
          )}
        >
          {t('Riesgo')} {detail.risk.score}
        </span>
      </header>

      <div className="grid grid-cols-3 gap-3">
        <Stat value={detail.risk.completed} label={t('Visitas')} />
        <Stat value={detail.risk.noShows} label={t('Ausencias')} />
        <Stat value={eur(spentCents)} label={t('Gastado')} />
      </div>

      <section className="mt-4 rounded-card border border-hairline bg-surface p-4">
        <h2 className="font-display text-lg font-bold">{t('Datos y preferencias')}</h2>
        <div className="mt-3 space-y-3">
          <Field label={t('Nombre')}>
            <Input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={t('Teléfono')}>
              <Input
                type="tel"
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
              />
            </Field>
            <Field label={t('Cumpleaños')}>
              <Input
                type="date"
                value={form.birthday}
                onChange={(event) => setForm({ ...form, birthday: event.target.value })}
              />
            </Field>
          </div>
          <Field label={t('Email')}>
            <Input
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
          </Field>
          <TextArea
            label={t('Preferencias')}
            value={form.preferences}
            onChange={(value) => setForm({ ...form, preferences: value })}
          />
          <TextArea
            label={t('Alergias')}
            value={form.allergies}
            onChange={(value) => setForm({ ...form, allergies: value })}
          />
          <TextArea
            label={t('Notas de estilo')}
            value={form.styleNotes}
            onChange={(value) => setForm({ ...form, styleNotes: value })}
          />
          <TextArea
            label={t('Notas internas')}
            value={form.internalNotes}
            onChange={(value) => setForm({ ...form, internalNotes: value })}
          />
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={form.marketingConsent}
              onChange={(event) => setForm({ ...form, marketingConsent: event.target.checked })}
              className="size-5"
            />
            {t('Ha aceptado recibir campañas del negocio')}
          </label>
          <Button
            className="w-full"
            disabled={saveMutation.isPending || !form.name.trim()}
            onClick={() => saveMutation.mutate()}
          >
            {t('Guardar cambios')}
          </Button>
        </div>
      </section>

      <section className="mt-4 rounded-card border border-hairline bg-surface p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold">{t('Código de recomendación')}</h2>
            <p className="text-sm text-muted">
              {t('Este código identifica al cliente que recomienda.')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(detail.client.referralCode);
              toast.success(tx('Copiado'));
            }}
            className="flex items-center gap-2 rounded-full bg-paper-soft px-3 py-2 font-mono text-sm font-bold"
          >
            {detail.client.referralCode}
            <Copy className="size-3.5" />
          </button>
        </div>
      </section>

      {(loyaltyQuery.data?.progress.length ?? 0) > 0 ? (
        <section className="mt-4">
          <h2 className="mb-2 font-display text-lg font-bold">{t('Fidelización')}</h2>
          <div className="space-y-2">
            {loyaltyQuery.data?.progress.map((progress) => (
              <div
                key={progress.program.id}
                className="rounded-card border border-lime/50 bg-lime/10 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{progress.program.name}</p>
                    <p className="text-sm text-muted">{progress.program.reward}</p>
                  </div>
                  <span className="font-display text-lg font-bold">
                    {progress.value}/{progress.program.threshold}
                  </span>
                </div>
                {progress.available > 0 ? (
                  <Button
                    size="sm"
                    className="mt-3 w-full"
                    onClick={() => redeemMutation.mutate(progress.program.id)}
                  >
                    {t('Entregar recompensa')}
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {(offersQuery.data?.offers.filter((offer) => offer.isActive).length ?? 0) > 0 ? (
        <section className="mt-4 rounded-card border border-hairline bg-surface p-4">
          <h2 className="font-display text-lg font-bold">{t('Asignar pack, bono o regalo')}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {offersQuery.data?.offers
              .filter((offer) => offer.isActive)
              .map((offer) => (
                <button
                  key={offer.id}
                  type="button"
                  onClick={() => issueOfferMutation.mutate(offer.id)}
                  className="rounded-full border border-hairline px-3 py-2 text-sm font-semibold"
                >
                  <Gift className="mr-1 inline size-3.5" /> {offer.name}
                </button>
              ))}
          </div>
        </section>
      ) : null}

      {detail.entitlements.length > 0 ? (
        <section className="mt-4">
          <h2 className="mb-2 font-display text-lg font-bold">{t('Beneficios activos')}</h2>
          <div className="space-y-2">
            {detail.entitlements.map((item) => (
              <div key={item.id} className="rounded-card border border-hairline bg-surface p-3">
                <p className="font-semibold">{item.offerName}</p>
                <p className="text-sm text-muted">
                  {item.unitsRemaining != null
                    ? `${item.unitsRemaining} ${t('usos restantes')}`
                    : item.balanceCents != null
                      ? eur(item.balanceCents)
                      : item.status}
                </p>
                {item.status === 'active' &&
                item.unitsRemaining != null &&
                item.unitsRemaining > 0 ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-3 w-full"
                    disabled={useEntitlementMutation.isPending}
                    onClick={() =>
                      useEntitlementMutation.mutate({ id: item.id, units: 1, amountCents: 0 })
                    }
                  >
                    {t('Usar una sesión')}
                  </Button>
                ) : null}
                {item.status === 'active' && item.balanceCents != null && item.balanceCents > 0 ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-3 w-full"
                    onClick={() => {
                      setBalanceTarget(item);
                      setBalanceAmount('');
                    }}
                  >
                    {t('Usar saldo')}
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <button
        type="button"
        onClick={() => blockMutation.mutate(detail.risk.isBlocked)}
        className={cn(
          'mt-5 flex w-full items-center justify-center gap-2 rounded-full border py-3 text-[15px] font-semibold',
          detail.risk.isBlocked ? 'border-hairline' : 'border-coral/40 text-coral',
        )}
      >
        <ShieldAlert className="size-4" />{' '}
        {detail.risk.isBlocked ? t('Desbloquear cliente') : t('Bloquear reservas online')}
      </button>

      {detail.sanctions.length > 0 ? (
        <section className="mt-6">
          <h2 className="mb-2 font-display text-lg font-bold">{t('Historial de protección')}</h2>
          <div className="space-y-2">
            {detail.sanctions.map((sanction) => (
              <div key={sanction.id} className="rounded-xl bg-paper-soft p-3 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="font-semibold">
                    {t(
                      sanction.action === 'warning'
                        ? 'Aviso'
                        : sanction.action === 'blocked'
                          ? 'Bloqueo'
                          : 'Desbloqueo',
                    )}
                  </span>
                  <span className="text-muted">
                    {new Intl.DateTimeFormat(currentLocale(), {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    }).format(new Date(sanction.createdAt))}
                  </span>
                </div>
                {sanction.reason ? <p className="mt-1 text-muted">{sanction.reason}</p> : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <h2 className="mt-8 mb-3 font-display text-lg font-bold">{t('Historial de citas')}</h2>
      <div className="flex flex-col gap-2">
        {detail.history.map((booking) => (
          <div
            key={booking.id}
            className="flex items-center justify-between gap-3 rounded-card border border-hairline bg-surface p-3"
          >
            <div className="min-w-0">
              <p className="font-semibold">
                {new Intl.DateTimeFormat(currentLocale(), {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                }).format(new Date(booking.startsAt))}
              </p>
              <p className="truncate text-sm text-muted">
                {booking.serviceName} · {booking.stylistName}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-display font-bold">{eur(booking.priceCents)}</p>
              <p
                className={cn(
                  'text-xs',
                  ['cancelled', 'no_show'].includes(booking.status) ? 'text-coral' : 'text-muted',
                )}
              >
                {t(
                  booking.status === 'completed'
                    ? 'Realizada'
                    : booking.status === 'no_show'
                      ? 'Ausencia'
                      : booking.status === 'cancelled'
                        ? 'Cancelada'
                        : 'Confirmada',
                )}
              </p>
            </div>
          </div>
        ))}
      </div>
      {balanceTarget ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50">
          <button
            type="button"
            aria-label={t('Cerrar')}
            onClick={() => setBalanceTarget(null)}
            className="absolute inset-0"
          />
          <section className="safe-bottom relative w-full max-w-md rounded-t-[28px] bg-paper p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-muted">
                  {t('Usar saldo')}
                </p>
                <h2 className="mt-1 font-display text-xl font-bold">{balanceTarget.offerName}</h2>
                <p className="mt-0.5 text-sm text-muted">
                  {t('Disponible')}: {eur(balanceTarget.balanceCents ?? 0)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBalanceTarget(null)}
                className="flex size-9 items-center justify-center rounded-full border border-hairline"
              >
                <X className="size-4" />
              </button>
            </div>
            <Field className="mt-4" label={t('Importe utilizado (€)')}>
              <Input
                type="number"
                min="0.01"
                max={(balanceTarget.balanceCents ?? 0) / 100}
                step="0.01"
                value={balanceAmount}
                onChange={(event) => setBalanceAmount(event.target.value)}
              />
            </Field>
            <Button
              size="lg"
              className="mt-4 w-full"
              disabled={
                useEntitlementMutation.isPending ||
                Number(balanceAmount) <= 0 ||
                Math.round(Number(balanceAmount) * 100) > (balanceTarget.balanceCents ?? 0)
              }
              onClick={() =>
                useEntitlementMutation.mutate({
                  id: balanceTarget.id,
                  units: 0,
                  amountCents: Math.round(Number(balanceAmount) * 100),
                })
              }
            >
              {t('Confirmar uso')}
            </Button>
          </section>
        </div>
      ) : null}
    </main>
  );
}

function TextArea({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={3}
        maxLength={3000}
        className="w-full rounded-xl border border-hairline bg-surface p-3 text-[16px] outline-none focus:border-ink"
      />
    </label>
  );
}
