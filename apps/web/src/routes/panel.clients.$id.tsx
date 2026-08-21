import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { eur } from '@/components/superadmin/ui';
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';

interface Detail {
  customer: { id: string; name: string | null; email: string | null; phone: string | null };
  stats: {
    total: number;
    done: number;
    noShows: number;
    spentCents: number;
    lastVisit: string | null;
  };
  history: {
    id: string;
    startsAt: string;
    status: 'confirmed' | 'cancelled' | 'no_show';
    cancellationReason: string | null;
    cancelledBy: 'customer' | 'salon' | 'system' | null;
    serviceName: string;
    stylistName: string;
    priceCents: number;
  }[];
  note: string;
  blocked: boolean;
  loyalty: {
    threshold: number;
    reward: string | null;
    visits: number;
    redeemed: number;
    rewardsAvailable: number;
  } | null;
}

export const Route = createFileRoute('/panel/clients/$id')({
  component: ClientDetailPage,
});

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
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['client', id],
    queryFn: () => adminApi<Detail>(`/customers/${id}`),
  });

  const [note, setNote] = useState('');
  useEffect(() => {
    if (query.data) setNote(query.data.note);
  }, [query.data]);

  const saveNote = useMutation({
    mutationFn: () =>
      adminApi(`/customers/${id}/note`, { method: 'PUT', body: JSON.stringify({ note }) }),
    onSuccess: () => toast.success(tx('Cambios guardados')),
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  const toggleBlock = useMutation({
    mutationFn: (block: boolean) =>
      block
        ? adminApi('/blocks', { method: 'POST', body: JSON.stringify({ customerId: id }) })
        : adminApi(`/blocks/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['client', id] }),
  });

  const redeemLoyalty = useMutation({
    mutationFn: () => adminApi(`/customers/${id}/redeem-loyalty`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['client', id] });
      toast.success(tx('Recompensa entregada'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  if (query.isLoading) return <PageLoader />;
  const d = query.data;
  if (!d) return null;

  return (
    <main className="safe-top px-5 pb-10">
      <header className="flex items-center gap-2 py-4">
        <Link
          to="/panel/clients"
          className="-ml-2 flex size-10 items-center justify-center rounded-full hover:bg-paper-soft"
          aria-label="back"
        >
          <ChevronLeft className="size-5" />
        </Link>
        <h1 className="truncate font-display text-2xl font-bold tracking-tight">
          {d.customer.name || d.customer.phone || '—'}
        </h1>
      </header>

      <div className="flex flex-col gap-1 text-sm text-muted">
        {d.customer.phone ? (
          <a href={`tel:${d.customer.phone}`} className="font-medium text-ink">
            {d.customer.phone}
          </a>
        ) : null}
        {d.customer.email ? <span>{d.customer.email}</span> : null}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <Stat value={d.stats.done} label={t('Realizadas')} />
        <Stat value={d.stats.noShows} label={t('Ausencias')} />
        <Stat value={eur(d.stats.spentCents)} label={t('Total gastado')} />
      </div>

      {d.loyalty ? (
        <div className="mt-4 rounded-card border border-lime/50 bg-lime/10 p-4">
          <div className="flex items-baseline justify-between">
            <p className="text-[15px] font-medium">{t('Fidelidad')}</p>
            <p className="text-sm tabular-nums text-muted">
              {Math.min(
                d.loyalty.visits - d.loyalty.redeemed * d.loyalty.threshold,
                d.loyalty.threshold,
              )}
              /{d.loyalty.threshold}
            </p>
          </div>
          <p className="mt-0.5 text-sm text-muted">
            {t('Recompensa')}: {d.loyalty.reward || '—'}
          </p>
          {d.loyalty.rewardsAvailable > 0 ? (
            <Button
              size="sm"
              className="mt-3 w-full"
              disabled={redeemLoyalty.isPending}
              onClick={() => redeemLoyalty.mutate()}
            >
              {t('Recompensa entregada')}
              {d.loyalty.rewardsAvailable > 1 ? ` (${d.loyalty.rewardsAvailable})` : ''}
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-5">
        <p className="mb-2 text-[15px] font-medium">{t('Notas')}</p>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder={t('Opcional')}
          className="w-full rounded-xl border border-hairline bg-surface p-3 text-[15px] outline-none focus:border-ink"
        />
        <Button
          size="sm"
          variant="outline"
          className="mt-2"
          disabled={saveNote.isPending}
          onClick={() => saveNote.mutate()}
        >
          {t('Guardar')}
        </Button>
      </div>

      <button
        type="button"
        onClick={() => toggleBlock.mutate(!d.blocked)}
        className={`mt-5 w-full rounded-full border py-3 text-[15px] font-medium transition-colors ${
          d.blocked
            ? 'border-hairline text-ink hover:bg-paper-soft'
            : 'border-coral/40 text-coral hover:bg-coral-soft'
        }`}
      >
        {d.blocked ? t('Desbloquear') : t('Bloquear')}
      </button>

      <h2 className="mt-8 mb-3 font-display text-lg font-bold">{t('Historial')}</h2>
      {d.history.length === 0 ? (
        <p className="text-[15px] text-muted">{t('Sin citas')}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {d.history.map((b) => (
            <div
              key={b.id}
              className="flex items-center justify-between gap-3 rounded-card border border-hairline bg-surface p-3"
            >
              <div className="min-w-0">
                <p className="text-[15px] font-medium capitalize">
                  {new Intl.DateTimeFormat(currentLocale(), {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  }).format(new Date(b.startsAt))}
                </p>
                <p className="truncate text-sm text-muted">
                  {b.serviceName} · {b.stylistName}
                </p>
                {b.cancellationReason ? (
                  <p className="mt-1 text-xs text-muted">
                    {t('Motivo')}: {b.cancellationReason}
                  </p>
                ) : null}
              </div>
              <div className="shrink-0 text-right">
                {b.status === 'cancelled' ? (
                  <span className="text-sm text-coral">{t('Cancelada')}</span>
                ) : b.status === 'no_show' ? (
                  <span className="text-sm text-coral">{t('Ausencia')}</span>
                ) : (
                  <span className="font-display font-bold tabular-nums">{eur(b.priceCents)}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
