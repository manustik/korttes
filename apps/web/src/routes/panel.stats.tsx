import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import {
  CalendarRange,
  Clock3,
  type LucideIcon,
  Megaphone,
  Repeat2,
  TrendingUp,
  UsersRound,
} from 'lucide-react';
import { useState } from 'react';
import { BarChart, Card, eur, KpiCard, Table, Td, Th } from '@/components/superadmin/ui';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { addDays, cn, todayDateString } from '@/lib/utils';

interface PerformanceRow {
  id: string;
  name: string;
  bookings: number;
  completed: number;
  cancelled: number;
  noShows: number;
  revenueCents: number;
  bookedMinutes: number;
}

interface TeamPerformance extends PerformanceRow {
  role: string;
  tipsCents: number;
  estimatedCommissionCents: number;
  targetCents: number | null;
}

interface Analytics {
  range: { from: string; to: string };
  kpis: {
    bookings: number;
    completed: number;
    cancelled: number;
    noShows: number;
    revenueCents: number;
    collectedCents: number;
    tipsCents: number;
    averageTicketCents: number;
    attendanceRate: number;
    cancellationRate: number;
    noShowRate: number;
    occupancyRate: number;
    bookedMinutes: number;
    capacityMinutes: number;
    averageLeadHours: number;
    uniqueClients: number;
    newClients: number;
    returningClients: number;
    repeatRate: number;
    recoveredBookings: number;
    recoveredRevenueCents: number;
  };
  daily: {
    date: string;
    bookings: number;
    completed: number;
    revenueCents: number;
    noShows: number;
  }[];
  services: PerformanceRow[];
  team: TeamPerformance[];
  sources: { source: string; count: number }[];
  paymentMethods: { method: string; amountCents: number }[];
  waitlist: { recoveredBookings: number; recoveredRevenueCents: number };
  promotions: { discountedBookings: number; estimatedDiscountCents: number };
  cohorts: { cohort: string; clients: number; repeated: number; retentionRate: number }[];
}

type Preset = '7d' | '30d' | '90d' | 'ytd' | 'custom';

export const Route = createFileRoute('/panel/stats')({
  component: StatsPage,
});

function presetRange(preset: Preset): { from: string; to: string } {
  const to = todayDateString();
  if (preset === 'ytd') return { from: `${to.slice(0, 4)}-01-01`, to };
  const days = preset === '7d' ? 6 : preset === '90d' ? 89 : 29;
  return { from: addDays(to, -days), to };
}

function StatsPage() {
  const { t } = useI18n();
  const initial = presetRange('30d');
  const [preset, setPreset] = useState<Preset>('30d');
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const query = useQuery({
    queryKey: ['analytics', from, to],
    queryFn: () => adminApi<Analytics>(`/analytics?from=${from}&to=${to}`),
  });

  function pickPreset(next: Exclude<Preset, 'custom'>) {
    const range = presetRange(next);
    setPreset(next);
    setFrom(range.from);
    setTo(range.to);
  }

  return (
    <main className="safe-top px-5 pb-5">
      <header className="py-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
              {t('Rendimiento')}
            </p>
            <h1 className="font-display text-3xl font-bold tracking-tight">{t('Estadísticas')}</h1>
          </div>
          <span className="flex size-11 items-center justify-center rounded-full bg-lime/20">
            <TrendingUp className="size-5" />
          </span>
        </div>
      </header>

      <div className="-mx-5 overflow-x-auto px-5 pb-2">
        <div className="flex min-w-max gap-2">
          {(
            [
              ['7d', '7 días'],
              ['30d', '30 días'],
              ['90d', '90 días'],
              ['ytd', 'Este año'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => pickPreset(id)}
              className={cn(
                'h-9 rounded-full border px-3 text-xs font-semibold',
                preset === id
                  ? 'border-ink bg-ink text-paper'
                  : 'border-hairline bg-surface text-muted',
              )}
            >
              {t(label)}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPreset('custom')}
            className={cn(
              'h-9 rounded-full border px-3 text-xs font-semibold',
              preset === 'custom'
                ? 'border-ink bg-ink text-paper'
                : 'border-hairline bg-surface text-muted',
            )}
          >
            {t('Personalizado')}
          </button>
        </div>
      </div>

      {preset === 'custom' ? (
        <div className="mb-3 grid grid-cols-2 gap-2 rounded-card border border-hairline bg-surface p-3">
          <label className="text-xs font-semibold text-muted">
            {t('Desde')}
            <input
              type="date"
              value={from}
              max={to}
              onChange={(event) => setFrom(event.target.value)}
              className="mt-1 h-11 w-full rounded-chip border border-hairline bg-paper px-2 text-sm text-ink"
            />
          </label>
          <label className="text-xs font-semibold text-muted">
            {t('Hasta')}
            <input
              type="date"
              value={to}
              min={from}
              max={todayDateString()}
              onChange={(event) => setTo(event.target.value)}
              className="mt-1 h-11 w-full rounded-chip border border-hairline bg-paper px-2 text-sm text-ink"
            />
          </label>
        </div>
      ) : null}

      {query.isLoading ? <PageLoader /> : null}
      {query.isError ? (
        <p className="rounded-card border border-coral/30 bg-coral/5 p-4 text-sm text-coral">
          {t('No se han podido cargar las estadísticas.')}
        </p>
      ) : null}
      {query.data ? <AnalyticsContent data={query.data} /> : null}
    </main>
  );
}

function AnalyticsContent({ data }: { data: Analytics }) {
  const { t } = useI18n();
  const kpi = data.kpis;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <KpiCard
          label={t('Facturación')}
          value={eur(kpi.revenueCents)}
          sub={`${kpi.completed} ${t('servicios completados')}`}
        />
        <KpiCard
          label={t('Ocupación')}
          value={`${kpi.occupancyRate}%`}
          sub={`${Math.round(kpi.bookedMinutes / 60)}h / ${Math.round(kpi.capacityMinutes / 60)}h`}
        />
        <KpiCard
          label={t('Ticket medio')}
          value={eur(kpi.averageTicketCents)}
          sub={`${eur(kpi.tipsCents)} ${t('en propinas')}`}
        />
        <KpiCard
          label={t('Clientes recurrentes')}
          value={`${kpi.repeatRate}%`}
          sub={`${kpi.returningClients} ${t('recurrentes')}`}
        />
      </div>

      <Card>
        <div className="grid grid-cols-3 gap-4">
          <CompactMetric icon={UsersRound} value={kpi.uniqueClients} label={t('Clientes')} />
          <CompactMetric icon={Clock3} value={`${kpi.averageLeadHours}h`} label={t('Antelación')} />
          <CompactMetric icon={Repeat2} value={`${kpi.attendanceRate}%`} label={t('Asistencia')} />
        </div>
      </Card>

      <Card>
        <SectionTitle title={t('Evolución diaria')} detail={t('Ingresos de citas completadas')} />
        <BarChart
          data={data.daily.map((day) => ({ date: day.date, value: day.revenueCents }))}
          format={eur}
        />
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <SignalCard
          icon={CalendarRange}
          label={t('Huecos recuperados')}
          value={String(data.waitlist.recoveredBookings)}
          detail={eur(data.waitlist.recoveredRevenueCents)}
        />
        <SignalCard
          icon={Megaphone}
          label={t('Con promoción')}
          value={String(data.promotions.discountedBookings)}
          detail={`${eur(data.promotions.estimatedDiscountCents)} ${t('invertidos')}`}
        />
      </div>

      <Card>
        <SectionTitle title={t('Salud de la agenda')} detail={`${kpi.bookings} ${t('reservas')}`} />
        <div className="grid grid-cols-3 gap-3">
          <Rate value={`${kpi.cancellationRate}%`} label={t('Canceladas')} />
          <Rate value={`${kpi.noShowRate}%`} label={t('Ausencias')} />
          <Rate value={String(kpi.newClients)} label={t('Nuevos')} />
        </div>
      </Card>

      <Card>
        <SectionTitle title={t('Origen de las reservas')} detail={t('Dónde nace cada cita')} />
        <HorizontalBars
          rows={data.sources.map((row) => ({
            label: sourceLabel(row.source, t),
            value: row.count,
          }))}
        />
      </Card>

      {data.services.length > 0 ? (
        <section>
          <SectionTitle title={t('Servicios')} detail={t('Ordenados por facturación')} />
          <Table>
            <thead>
              <tr>
                <Th>{t('Servicio')}</Th>
                <Th className="text-right">{t('Citas')}</Th>
                <Th className="text-right">{t('Ingresos')}</Th>
              </tr>
            </thead>
            <tbody>
              {data.services.map((service) => (
                <tr key={service.id}>
                  <Td>
                    <p className="font-medium">{service.name}</p>
                    <p className="text-xs text-muted">
                      {service.noShows} {t('ausencias')} · {service.cancelled} {t('canceladas')}
                    </p>
                  </Td>
                  <Td className="text-right tabular-nums">{service.completed}</Td>
                  <Td className="text-right tabular-nums">{eur(service.revenueCents)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </section>
      ) : null}

      {data.team.length > 0 ? (
        <section>
          <SectionTitle title={t('Equipo')} detail={t('Rendimiento y comisión estimada')} />
          <div className="flex flex-col gap-2">
            {data.team.map((member) => {
              const targetProgress = member.targetCents
                ? Math.min(100, Math.round((member.revenueCents / member.targetCents) * 100))
                : null;
              return (
                <Card key={member.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{member.name}</p>
                      <p className="text-xs text-muted">
                        {member.completed} {t('realizadas')} · {member.noShows} {t('ausencias')}
                      </p>
                    </div>
                    <p className="font-display text-lg font-bold">{eur(member.revenueCents)}</p>
                  </div>
                  {targetProgress != null ? (
                    <div className="mt-3">
                      <div className="mb-1 flex justify-between text-xs text-muted">
                        <span>{t('Objetivo mensual')}</span>
                        <span>{targetProgress}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-hairline">
                        <div
                          className="h-full rounded-full bg-lime"
                          style={{ width: `${targetProgress}%` }}
                        />
                      </div>
                    </div>
                  ) : null}
                  <div className="mt-3 flex justify-between text-xs text-muted">
                    <span>{t('Comisión estimada')}</span>
                    <span className="font-semibold text-ink">
                      {eur(member.estimatedCommissionCents)}
                    </span>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      ) : null}

      {data.cohorts.length > 0 ? (
        <section>
          <SectionTitle
            title={t('Retención por cohorte')}
            detail={t('Clientes que volvieron después de su primera visita')}
          />
          <Table>
            <thead>
              <tr>
                <Th>{t('Alta')}</Th>
                <Th className="text-right">{t('Clientes')}</Th>
                <Th className="text-right">{t('Volvieron')}</Th>
              </tr>
            </thead>
            <tbody>
              {data.cohorts.map((cohort) => (
                <tr key={cohort.cohort}>
                  <Td className="font-medium">{cohort.cohort}</Td>
                  <Td className="text-right tabular-nums">{cohort.clients}</Td>
                  <Td className="text-right tabular-nums">{cohort.retentionRate}%</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </section>
      ) : null}

      {data.paymentMethods.length > 0 ? (
        <Card>
          <SectionTitle
            title={t('Cobros registrados')}
            detail={t('Solo control operativo; Korttes no procesa estos pagos')}
          />
          <div className="flex flex-col divide-y divide-hairline">
            {data.paymentMethods.map((method) => (
              <div key={method.method} className="flex items-center justify-between py-2.5 text-sm">
                <span>{paymentLabel(method.method, t)}</span>
                <span className="font-semibold tabular-nums">{eur(method.amountCents)}</span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}

function CompactMetric({
  icon: Icon,
  value,
  label,
}: {
  icon: LucideIcon;
  value: string | number;
  label: string;
}) {
  return (
    <div>
      <Icon className="mb-2 size-4 text-muted" />
      <p className="font-display text-xl font-bold tabular-nums">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

function SignalCard({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <Card className="p-4">
      <Icon className="size-4 text-muted" />
      <p className="mt-3 font-display text-3xl font-bold tabular-nums">{value}</p>
      <p className="text-sm font-medium">{label}</p>
      <p className="mt-0.5 text-xs text-muted">{detail}</p>
    </Card>
  );
}

function SectionTitle({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</p>
      <p className="text-right text-xs text-muted">{detail}</p>
    </div>
  );
}

function Rate({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="font-display text-2xl font-bold tabular-nums">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

function HorizontalBars({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  if (rows.length === 0) return <p className="text-sm text-muted">—</p>;
  return (
    <div className="flex flex-col gap-3">
      {rows.map((row) => (
        <div key={row.label}>
          <div className="mb-1 flex justify-between text-xs">
            <span>{row.label}</span>
            <span className="tabular-nums text-muted">{row.value}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-hairline">
            <div
              className="h-full rounded-full bg-lime"
              style={{ width: `${(row.value / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function sourceLabel(source: string, t: (key: string) => string): string {
  return (
    {
      online: t('Online'),
      phone: t('Llamada'),
      walk_in: t('Sin cita'),
      admin: t('Manual'),
    }[source] ?? source
  );
}

function paymentLabel(method: string, t: (key: string) => string): string {
  return (
    {
      cash: t('Efectivo'),
      card: t('Tarjeta'),
      transfer: t('Transferencia'),
      bizum: 'Bizum',
      other: t('Otro'),
    }[method] ?? method
  );
}
