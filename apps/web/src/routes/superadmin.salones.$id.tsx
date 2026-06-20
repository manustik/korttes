import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { Card, eur, SubscriptionBadge, Table, Td, Th } from '@/components/superadmin/ui';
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
  sms: { total: number; sent: number; failed: number; last30d: number; estCostCents: number };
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

  if (query.isLoading || !query.data) return <PageLoader />;
  const { salon, counts, payments, sms } = query.data;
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
          <h1 className="font-display text-3xl font-bold tracking-tight">{salon.name}</h1>
          <p className="mt-1 text-sm text-muted">
            /{salon.slug}
            {salon.address ? ` · ${salon.address}` : ''}
            {salon.phone ? ` · ${salon.phone}` : ''}
          </p>
        </div>
        <SubscriptionBadge status={salon.subscriptionStatus} />
      </div>

      {/* Subscription control */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-ink">Suscripción</p>
            <p className="text-sm text-muted">
              Renueva {fmtDate(salon.currentPeriodEnd)}
              {salon.cardLast4 ? ` · ${salon.cardBrand ?? 'tarjeta'} ···· ${salon.cardLast4}` : ''}
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={mutate.isPending}
              onClick={() => mutate.mutate({ status: 'active', periodEndDays: 30 })}
            >
              Regalar 30 días
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={mutate.isPending}
              onClick={() => mutate.mutate({ status: 'active', periodEndDays: 365 })}
            >
              Regalar 1 año
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={mutate.isPending || salon.subscriptionStatus === 'canceled'}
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
          </div>
        </div>
      </Card>

      {/* Counts */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat
          label="Reservas"
          value={counts.bookingsTotal}
          sub={`${counts.bookingsLast30d} en 30d`}
        />
        <Stat label="Canceladas" value={counts.bookingsCancelled} />
        <Stat label="Equipo / servicios" value={`${counts.stylists} / ${counts.services}`} />
        <Stat
          label="SMS"
          value={sms.total}
          sub={`${eur(sms.estCostCents)} · ${sms.failed} fallidos`}
        />
      </div>

      {/* Payments */}
      <div>
        <p className="mb-2 text-sm font-semibold text-ink">Pagos recientes</p>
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
  );
}

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <Card>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums">{value}</p>
      {sub ? <p className="text-xs text-muted">{sub}</p> : null}
    </Card>
  );
}
