import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { BarChart, Card, eur, KpiCard, Table, Td, Th } from '@/components/superadmin/ui';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface Totals {
  revenueCents: number;
  done: number;
  cancelled: number;
}
interface Stats {
  today: { revenueCents: number; bookings: number };
  week: { booked: number; done: number };
  last30: { cancelled: number; noShows: number; noShowRate: number };
  monthly: { month: string; revenueCents: number }[];
  byStylist: { name: string; booked: number; done: number }[];
  totals: { ytd: Totals; all: Totals };
  avgTicketCents: number;
  peakHours: { hour: number; count: number }[];
  clients: { returning: number; new: number };
}

export const Route = createFileRoute('/panel/stats')({
  component: StatsPage,
});

function Metric({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div>
      <p className="font-display text-3xl font-bold tabular-nums">{value}</p>
      <p className="text-sm text-muted">{label}</p>
    </div>
  );
}

/** Mini bars over hour-of-day; reused-component labels assume dates, so inline. */
function PeakHours({ data }: { data: { hour: number; count: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div>
      <div className="flex items-end gap-[3px]" style={{ height: 110 }}>
        {data.map((d) => (
          <div key={d.hour} className="flex h-full flex-1 items-end">
            <div
              className="w-full rounded-t-sm bg-lime"
              style={{ height: `${(d.count / max) * 100}%`, minHeight: d.count > 0 ? 2 : 0 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[3px]">
        {data.map((d) => (
          <span key={d.hour} className="flex-1 text-center text-[9px] tabular-nums text-muted">
            {d.hour}
          </span>
        ))}
      </div>
    </div>
  );
}

function StatsPage() {
  const { t } = useI18n();
  const query = useQuery({ queryKey: ['stats'], queryFn: () => adminApi<Stats>('/stats') });

  if (query.isLoading) return <PageLoader />;
  const s = query.data;
  if (!s) return null;

  const totalClients = s.clients.returning + s.clients.new;
  const recurrentPct =
    totalClients > 0 ? Math.round((s.clients.returning / totalClients) * 100) : 0;
  const peak = s.peakHours.reduce((a, b) => (b.count > a.count ? b : a), { hour: 0, count: 0 });
  const peakHour = peak.count > 0 ? peak.hour : null;

  return (
    <main className="safe-top px-5 pb-4">
      <header className="py-4">
        <h1 className="font-display text-3xl font-bold tracking-tight">{t('Resumen')}</h1>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <KpiCard
          label={t('Hoy')}
          value={eur(s.today.revenueCents)}
          sub={`${s.today.bookings} ${t('Citas')}`}
        />
        <KpiCard label={t('Ticket medio')} value={eur(s.avgTicketCents)} />
      </div>

      <Card className="mt-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">
          {t('Esta semana')}
        </p>
        <div className="mt-2 flex gap-8">
          <Metric value={s.week.booked} label={t('Agendadas')} />
          <Metric value={s.week.done} label={t('Realizadas')} />
        </div>
      </Card>

      <Card className="mt-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">
          {t('Últimos 30 días')}
        </p>
        <div className="mt-2 flex gap-8">
          <Metric value={s.last30.cancelled} label={t('Cancelaciones')} />
          <Metric value={s.last30.noShows} label={t('Ausencias')} />
          <Metric value={`${s.last30.noShowRate}%`} label={t('% ausencias')} />
        </div>
      </Card>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <KpiCard
          label={t('Clientes recurrentes')}
          value={s.clients.returning}
          sub={`${recurrentPct}%`}
        />
        <KpiCard label={t('Clientes nuevos')} value={s.clients.new} />
      </div>

      <Card className="mt-3">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
          {t('Evolución mensual')}
        </p>
        <BarChart
          data={s.monthly.map((m) => ({ date: m.month, value: m.revenueCents }))}
          format={(n) => eur(n)}
        />
      </Card>

      <Card className="mt-3">
        <div className="mb-3 flex items-baseline justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            {t('Horas punta')}
          </p>
          {peakHour !== null ? (
            <p className="text-sm font-medium text-ink tabular-nums">{peakHour}h</p>
          ) : null}
        </div>
        <PeakHours data={s.peakHours} />
      </Card>

      {s.byStylist.length > 0 ? (
        <div className="mt-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            {t('Rendimiento por empleado')}
          </p>
          <Table>
            <thead>
              <tr>
                <Th>{t('Empleado')}</Th>
                <Th className="text-right">{t('Agendadas')}</Th>
                <Th className="text-right">{t('Realizadas')}</Th>
              </tr>
            </thead>
            <tbody>
              {s.byStylist.map((r) => (
                <tr key={r.name}>
                  <Td className="font-medium">{r.name}</Td>
                  <Td className="text-right tabular-nums">{r.booked}</Td>
                  <Td className="text-right tabular-nums">{r.done}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      ) : null}

      <div className="mt-3">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
          {t('Totales')}
        </p>
        <Table>
          <thead>
            <tr>
              <Th />
              <Th className="text-right">{t('Este año')}</Th>
              <Th className="text-right">{t('Histórico')}</Th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <Td className="font-medium">{t('Facturación')}</Td>
              <Td className="text-right tabular-nums">{eur(s.totals.ytd.revenueCents)}</Td>
              <Td className="text-right tabular-nums">{eur(s.totals.all.revenueCents)}</Td>
            </tr>
            <tr>
              <Td className="font-medium">{t('Realizadas')}</Td>
              <Td className="text-right tabular-nums">{s.totals.ytd.done}</Td>
              <Td className="text-right tabular-nums">{s.totals.all.done}</Td>
            </tr>
            <tr>
              <Td className="font-medium">{t('Cancelaciones')}</Td>
              <Td className="text-right tabular-nums">{s.totals.ytd.cancelled}</Td>
              <Td className="text-right tabular-nums">{s.totals.all.cancelled}</Td>
            </tr>
          </tbody>
        </Table>
      </div>
    </main>
  );
}
