import { hasProPlan } from '@korttes/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import {
  Card,
  DataPair,
  eur,
  MobileDataCard,
  MobileList,
  SubscriptionBadge,
  Table,
  Td,
  Th,
} from '@/components/superadmin/ui';
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/ui/spinner';
import { superadminApi } from '@/lib/api';

interface Detail {
  salon: {
    id: string;
    name: string;
    slug: string;
    address: string | null;
    phone: string | null;
    subscriptionStatus: string;
    accessSuspended: boolean;
    currentPeriodEnd: string | null;
    canceledAt: string | null;
    cardBrand: string | null;
    cardLast4: string | null;
    createdAt: string;
  };
  counts: {
    stylists: number;
    services: number;
    bookingsTotal: number;
    bookingsCancelled: number;
    bookingsLast30d: number;
  };
  payments: {
    id: string;
    order: string;
    amountCents: number;
    status: string;
    kind: string;
    createdAt: string;
    paidAt: string | null;
  }[];
}

export const Route = createFileRoute('/superadmin/salones/$id')({
  component: SalonDetailPage,
});

function SalonDetailPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['sa-salon', id],
    queryFn: () => superadminApi<Detail>(`/salons/${id}`),
  });

  const mutate = useMutation({
    mutationFn: (body: { status: string; periodEndDays?: number }) =>
      superadminApi(`/salons/${id}/subscription`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sa-salon', id] });
      qc.invalidateQueries({ queryKey: ['sa-salons'] });
      toast.success('Suscripción actualizada');
    },
    onError: () => toast.error('No se pudo actualizar'),
  });

  if (query.isLoading) return <PageLoader />;
  if (query.isError || !query.data) {
    return (
      <Card className="flex min-h-64 flex-col items-center justify-center gap-3 text-center">
        <p className="font-display text-xl font-bold">No se pudo cargar el salón</p>
        <button
          type="button"
          onClick={() => query.refetch()}
          className="min-h-11 rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-surface"
        >
          Reintentar
        </button>
      </Card>
    );
  }
  const { salon, counts, payments } = query.data;
  const fmtDate = (s: string | null) => (s ? new Date(s).toLocaleDateString('es-ES') : '—');

  return (
    <div className="flex flex-col gap-6">
      <Link
        to="/superadmin/salones"
        className="flex items-center gap-1.5 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" />
        Salones
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="break-words font-display text-2xl font-bold tracking-tight sm:text-3xl">
            {salon.name}
          </h1>
          <p className="mt-1 break-words text-sm leading-relaxed text-muted">
            /{salon.slug}
            {salon.address ? ` · ${salon.address}` : ''}
            {salon.phone ? ` · ${salon.phone}` : ''}
          </p>
        </div>
        <SubscriptionBadge status={salon.subscriptionStatus} />
      </div>

      {/* Subscription control */}
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-ink">
              {salon.accessSuspended
                ? 'Cuenta suspendida'
                : hasProPlan(salon)
                  ? 'Korttes Pro'
                  : 'Plan Gratis'}
            </p>
            <p className="text-sm text-muted">
              Renueva {fmtDate(salon.currentPeriodEnd)}
              {salon.cardLast4 ? ` · ${salon.cardBrand ?? 'tarjeta'} ···· ${salon.cardLast4}` : ''}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button
              size="sm"
              disabled={mutate.isPending}
              className="min-h-11"
              onClick={() => mutate.mutate({ status: 'active', periodEndDays: 30 })}
            >
              Regalar 30 días
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={mutate.isPending}
              className="min-h-11"
              onClick={() => mutate.mutate({ status: 'active', periodEndDays: 365 })}
            >
              Regalar 1 año
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={mutate.isPending || salon.accessSuspended}
              className="col-span-2 min-h-11 sm:col-span-1"
              onClick={() => {
                if (
                  window.confirm(
                    '¿Suspender este salón? Su página de reservas dejará de funcionar.',
                  )
                )
                  mutate.mutate({ status: 'canceled' });
              }}
            >
              Suspender
            </Button>
            {salon.accessSuspended && (
              <Button
                size="sm"
                variant="outline"
                disabled={mutate.isPending}
                onClick={() => mutate.mutate({ status: 'none' })}
              >
                Restaurar acceso Gratis
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Counts */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
        <Stat
          label="Reservas"
          value={counts.bookingsTotal}
          sub={`${counts.bookingsLast30d} en 30d`}
        />
        <Stat label="Canceladas" value={counts.bookingsCancelled} />
        <Stat
          label="Equipo / servicios"
          value={`${counts.stylists} / ${counts.services}`}
          className="col-span-2 sm:col-span-1"
        />
      </div>

      {/* Payments */}
      <div>
        <p className="mb-2 text-sm font-semibold text-ink">Pagos recientes</p>
        <MobileList>
          {payments.map((p) => (
            <MobileDataCard key={p.id}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium">{p.kind === 'initial' ? 'Alta' : 'Recurrente'}</p>
                  <p className="mt-0.5 text-xs text-muted">{fmtDate(p.createdAt)}</p>
                </div>
                <p className="font-display text-lg font-bold tabular-nums">{eur(p.amountCents)}</p>
              </div>
              <div className="mt-3 border-t border-hairline pt-3">
                <DataPair label="Estado" value={p.status} />
              </div>
            </MobileDataCard>
          ))}
          {payments.length === 0 ? (
            <MobileDataCard className="text-sm text-muted">Sin pagos</MobileDataCard>
          ) : null}
        </MobileList>

        <div className="hidden md:block">
          <Table>
            <thead>
              <tr>
                <Th>Fecha</Th>
                <Th>Tipo</Th>
                <Th className="text-right">Importe</Th>
                <Th>Estado</Th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <Td className="text-muted">{fmtDate(p.createdAt)}</Td>
                  <Td>{p.kind === 'initial' ? 'Alta' : 'Recurrente'}</Td>
                  <Td className="text-right tabular-nums">{eur(p.amountCents)}</Td>
                  <Td>{p.status}</Td>
                </tr>
              ))}
              {payments.length === 0 ? (
                <tr>
                  <Td className="text-muted">Sin pagos</Td>
                </tr>
              ) : null}
            </tbody>
          </Table>
        </div>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  className,
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
  className?: string;
}) {
  return (
    <Card className={className}>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 break-words font-display text-xl font-bold tabular-nums sm:text-2xl">
        {value}
      </p>
      {sub ? <p className="text-xs text-muted">{sub}</p> : null}
    </Card>
  );
}
