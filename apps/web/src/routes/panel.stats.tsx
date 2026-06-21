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

function StatsPage() {
  const { t } = useI18n();
  const query = useQuery({ queryKey: ['stats'], queryFn: () => adminApi<Stats>('/stats') });

  if (query.isLoading) return <PageLoader />;
  const s = query.data;
  if (!s) return null;

  return (
    <main className="safe-top px-5 pb-4">
      <header className="py-4">
        <h1 className="font-display text-3xl font-bold tracking-tight">{t('Resum')}</h1>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <KpiCard
          label={t('Avui')}
          value={eur(s.today.revenueCents)}
          sub={`${s.today.bookings} ${t('Cites')}`}
        />
        <KpiCard label={t('Tiquet mitjà')} value={eur(s.avgTicketCents)} />
      </div>

      <Card className="mt-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">
          {t('Aquesta setmana')}
        </p>
        <div className="mt-2 flex gap-8">
          <Metric value={s.week.booked} label={t('Agendades')} />
          <Metric value={s.week.done} label={t('Realitzades')} />
        </div>
      </Card>

      <Card className="mt-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">
          {t('Últims 30 dies')}
        </p>
        <div className="mt-2 flex gap-8">
          <Metric value={s.last30.cancelled} label={t('Cancel·lacions')} />
          <Metric value={s.last30.noShows} label={t('Absències')} />
          <Metric value={`${s.last30.noShowRate}%`} label={t('% absències')} />
        </div>
      </Card>

      <Card className="mt-3">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
          {t('Evolució mensual')}
        </p>
        <BarChart
          data={s.monthly.map((m) => ({ date: m.month, value: m.revenueCents }))}
          format={(n) => eur(n)}
        />
      </Card>

      {s.byStylist.length > 0 ? (
        <div className="mt-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            {t('Rendiment per empleat')}
          </p>
          <Table>
            <thead>
              <tr>
                <Th>{t('Empleat')}</Th>
                <Th className="text-right">{t('Agendades')}</Th>
                <Th className="text-right">{t('Realitzades')}</Th>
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
          {t('Totals')}
        </p>
        <Table>
          <thead>
            <tr>
              <Th />
              <Th className="text-right">{t('Aquest any')}</Th>
              <Th className="text-right">{t('Històric')}</Th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <Td className="font-medium">{t('Facturació')}</Td>
              <Td className="text-right tabular-nums">{eur(s.totals.ytd.revenueCents)}</Td>
              <Td className="text-right tabular-nums">{eur(s.totals.all.revenueCents)}</Td>
            </tr>
            <tr>
              <Td className="font-medium">{t('Realitzades')}</Td>
              <Td className="text-right tabular-nums">{s.totals.ytd.done}</Td>
              <Td className="text-right tabular-nums">{s.totals.all.done}</Td>
            </tr>
            <tr>
              <Td className="font-medium">{t('Cancel·lacions')}</Td>
              <Td className="text-right tabular-nums">{s.totals.ytd.cancelled}</Td>
              <Td className="text-right tabular-nums">{s.totals.all.cancelled}</Td>
            </tr>
          </tbody>
        </Table>
      </div>
    </main>
  );
}
