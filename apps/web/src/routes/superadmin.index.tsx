import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { BarChart, Card, eur, KpiCard } from '@/components/superadmin/ui';
import { PageLoader } from '@/components/ui/spinner';
import { superadminApi } from '@/lib/api';
import { cn } from '@/lib/utils';

interface Overview {
  salons: { total: number; byStatus: Record<string, number>; newThisMonth: number };
  activeSubscriptions: number;
  mrrCents: number;
  bookings: { last30d: number; cancelledLast30d: number };
  revenue: { paidLast30dCents: number };
  reminders: {
    sentLast30d: number;
    retrying: number;
    skippedLast30d: number;
    noSubscription: number;
  };
  churnRate: number;
}
interface Timeseries {
  range: string;
  buckets: {
    date: string;
    bookings: number;
    newSalons: number;
    revenueCents: number;
  }[];
}
type Range = '7d' | '30d' | '90d';
type Series = 'bookings' | 'revenueCents' | 'newSalons';

export const Route = createFileRoute('/superadmin/')({
  component: OverviewPage,
});

function OverviewPage() {
  const [range, setRange] = useState<Range>('30d');
  const [series, setSeries] = useState<Series>('bookings');

  const overview = useQuery({
    queryKey: ['sa-overview'],
    queryFn: () => superadminApi<Overview>('/overview'),
  });
  const ts = useQuery({
    queryKey: ['sa-timeseries', range],
    queryFn: () => superadminApi<Timeseries>(`/metrics/timeseries?range=${range}`),
  });

  if (overview.isLoading) return <PageLoader />;
  if (overview.isError || !overview.data) {
    return (
      <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-card border border-hairline bg-surface p-8 text-center">
        <p className="font-display text-xl font-bold">No se pudo cargar el resumen</p>
        <p className="max-w-sm text-sm text-muted">
          El resto del panel sigue disponible. Reintenta para actualizar las métricas.
        </p>
        <button
          type="button"
          onClick={() => overview.refetch()}
          className="rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-surface"
        >
          Reintentar
        </button>
      </div>
    );
  }
  const o = overview.data;

  const seriesMeta: Record<Series, { label: string; fmt: (n: number) => string }> = {
    bookings: { label: 'Reservas', fmt: (n) => String(n) },
    revenueCents: { label: 'Ingresos', fmt: (n) => eur(n) },
    newSalons: { label: 'Altas', fmt: (n) => String(n) },
  };

  return (
    <div className="flex flex-col gap-5 sm:gap-7">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted lg:hidden">
          Panel central
        </p>
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Resumen</h1>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        <KpiCard
          label="MRR"
          value={eur(o.mrrCents)}
          sub={`${o.activeSubscriptions} suscripciones activas`}
        />
        <KpiCard
          label="Salones"
          value={o.salons.total}
          sub={`+${o.salons.newThisMonth} este mes`}
        />
        <KpiCard
          label="Reservas (30d)"
          value={o.bookings.last30d}
          sub={`${o.bookings.cancelledLast30d} canceladas`}
        />
        <KpiCard label="Ingresos (30d)" value={eur(o.revenue.paidLast30dCents)} />
        <KpiCard label="Impagadas" value={o.salons.byStatus.past_due ?? 0} />
        <KpiCard label="Canceladas" value={o.salons.byStatus.canceled ?? 0} />
        <KpiCard label="Churn" value={`${(o.churnRate * 100).toFixed(1)}%`} />
        <KpiCard
          label="Recordatorios push (30d)"
          value={o.reminders.sentLast30d}
          sub={`${o.reminders.retrying} reintentando`}
        />
        <KpiCard
          label="Sin notificaciones"
          value={o.reminders.noSubscription}
          sub={`${o.reminders.skippedLast30d} omitidos (30d)`}
        />
      </div>

      <Card>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="grid grid-cols-3 gap-1.5 sm:flex">
            {(Object.keys(seriesMeta) as Series[]).map((s) => (
              <Chip key={s} active={series === s} onClick={() => setSeries(s)}>
                {seriesMeta[s].label}
              </Chip>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1.5 sm:flex">
            {(['7d', '30d', '90d'] as Range[]).map((r) => (
              <Chip key={r} active={range === r} onClick={() => setRange(r)}>
                {r}
              </Chip>
            ))}
          </div>
        </div>
        {ts.data ? (
          <BarChart
            data={ts.data.buckets.map((b) => ({ date: b.date, value: b[series] }))}
            format={seriesMeta[series].fmt}
          />
        ) : (
          <div className="h-40" />
        )}
      </Card>
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'min-h-10 rounded-chip border px-2.5 py-1.5 text-xs font-medium transition-colors sm:min-h-0 sm:px-3 sm:text-sm',
        active ? 'border-ink bg-ink text-surface' : 'border-hairline text-muted hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}
