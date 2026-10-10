import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import {
  BarChart3,
  Boxes,
  BriefcaseBusiness,
  CalendarDays,
  Camera,
  CircleUserRound,
  Clock3,
  Copy,
  LogIn,
  LogOut,
  Palmtree,
  Scissors,
  Target,
  TrendingUp,
  UserRound,
  X,
} from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { EnablePush } from '@/components/ui/enable-push';
import { Field } from '@/components/ui/field';
import { LangToggle } from '@/components/ui/lang-toggle';
import { PageLoader } from '@/components/ui/spinner';
import { ApiError, workerApi, workerUpload } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import { supabase } from '@/lib/supabase';
import { cn, formatPrice, formatTime, todayDateString } from '@/lib/utils';

type Tab = 'agenda' | 'management' | 'performance' | 'leave' | 'profile';

interface WorkerMembership {
  pro: boolean;
  stylistId: string;
  salonName: string;
  salonSlug: string;
  isActive: boolean;
  role: 'worker' | 'manager' | 'receptionist';
  resolvedPermissions: {
    agenda: boolean;
    clients: boolean;
    stats: boolean;
    operations: boolean;
  };
}

interface WorkerMe {
  worker: { id: string; uid: string; name: string | null; photoUrl: string | null };
  salons: WorkerMembership[];
}

interface WorkerBooking {
  id: string;
  startsAt: string;
  endsAt: string;
  status: 'confirmed' | 'cancelled' | 'no_show' | 'completed';
  customerName: string;
  salonName: string;
  salonTimezone: string;
  serviceName: string;
  source: 'online' | 'phone' | 'walk_in' | 'admin';
  confirmationStatus: 'not_required' | 'pending' | 'confirmed' | 'expired';
}

interface WorkerStats {
  range: { from: string; to: string };
  stats: {
    bookings: number;
    completed: number;
    noShows: number;
    cancelled: number;
    revenueCents: number;
    tipsCents: number;
    estimatedCommissionCents: number;
    targetCents: number | null;
  };
}

interface LeaveRequest {
  id: string;
  stylistId: string;
  startsOn: string;
  endsOn: string;
  reason: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  createdAt: string;
}

interface TimeEntry {
  id: string;
  stylistId: string;
  clockedInAt: string;
  clockedOutAt: string | null;
  note: string | null;
}

interface TeamManagement {
  date: string;
  salon: { name: string; timezone: string };
  permissions: WorkerMembership['resolvedPermissions'];
  agenda: Array<{
    id: string;
    startsAt: string;
    endsAt: string;
    status: WorkerBooking['status'];
    customerName: string;
    serviceName: string;
    stylistName: string;
    source: WorkerBooking['source'];
  }> | null;
  clients: {
    total: number;
    recent: Array<{
      id: string;
      name: string;
      email: string | null;
      phone: string | null;
      updatedAt: string;
    }>;
  } | null;
  stats: {
    bookings: number;
    completed: number;
    cancelled: number;
    noShows: number;
    revenueCents: number;
    tipsCents: number;
  } | null;
  operations: {
    activeProducts: number;
    lowStockProducts: number;
    inventoryCostCents: number;
    salesCents: number;
  } | null;
}

export const Route = createFileRoute('/trabajador')({
  validateSearch: (search: Record<string, unknown>): { invite?: string } => ({
    ...(typeof search.invite === 'string' ? { invite: search.invite } : {}),
  }),
  beforeLoad: async ({ search }) => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      const next = search.invite
        ? `/trabajador?invite=${encodeURIComponent(search.invite)}`
        : '/trabajador';
      throw redirect({ to: '/login', search: { next } });
    }
  },
  component: WorkerPage,
});

function WorkerPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { invite } = Route.useSearch();
  const joinedInvite = useRef<string | null>(null);
  const [tab, setTab] = useState<Tab>('agenda');
  const [selectedStylistId, setSelectedStylistId] = useState('');

  const me = useQuery({ queryKey: ['worker-me'], queryFn: () => workerApi<WorkerMe>('/me') });
  const bookings = useQuery({
    queryKey: ['worker-bookings'],
    queryFn: () => workerApi<{ bookings: WorkerBooking[] }>('/bookings'),
  });
  const leave = useQuery({
    queryKey: ['worker-leave'],
    queryFn: () => workerApi<{ leave: LeaveRequest[] }>('/leave'),
  });
  const timeEntries = useQuery({
    queryKey: ['worker-time-entries'],
    queryFn: () => workerApi<{ entries: TimeEntry[] }>('/time-entries'),
  });
  const stats = useQuery({
    queryKey: ['worker-stats', selectedStylistId],
    queryFn: () => workerApi<WorkerStats>(`/salons/${selectedStylistId}/stats`),
    enabled: Boolean(me.data?.salons.find((salon) => salon.stylistId === selectedStylistId)?.pro),
  });
  const selectedMembership = me.data?.salons.find((salon) => salon.stylistId === selectedStylistId);
  useEffect(() => {
    if (
      selectedMembership &&
      !selectedMembership.pro &&
      ['performance', 'management', 'leave'].includes(tab)
    )
      setTab('agenda');
  }, [selectedMembership, tab]);
  const canManage = Boolean(
    selectedMembership?.isActive &&
      selectedMembership.pro &&
      Object.values(selectedMembership.resolvedPermissions).some(Boolean),
  );

  useEffect(() => {
    const active = me.data?.salons.find((salon) => salon.isActive);
    if (!selectedStylistId && active) setSelectedStylistId(active.stylistId);
  }, [me.data, selectedStylistId]);

  const join = useMutation({
    mutationFn: (code: string) =>
      workerApi<{ salonName: string }>('/join', {
        method: 'POST',
        body: JSON.stringify({ code }),
      }),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ['worker-me'] });
      toast.success(`${tx('Te has unido a')} ${result.salonName}`);
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError && error.status === 404
          ? tx('Código no válido')
          : tx('Ha habido un error'),
      ),
  });

  useEffect(() => {
    if (!invite || joinedInvite.current === invite) return;
    joinedInvite.current = invite;
    join.mutate(invite);
    navigate({ to: '/trabajador', search: {}, replace: true });
  }, [invite, join, navigate]);

  useEffect(() => {
    if (tab === 'management' && !canManage) setTab('agenda');
  }, [canManage, tab]);

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: '/' });
  }

  if (me.isLoading) return <PageLoader />;
  if (!me.data) return null;

  const tabs = [
    ['agenda', CalendarDays, 'Agenda'],
    ...(canManage ? ([['management', BriefcaseBusiness, 'Gestión']] as const) : []),
    ...(selectedMembership?.pro
      ? ([
          ['performance', BarChart3, 'Rendimiento'],
          ['leave', Palmtree, 'Ausencias'],
        ] as const)
      : []),
    ['profile', UserRound, 'Perfil'],
  ] as const;

  return (
    <main className="safe-top safe-bottom mx-auto min-h-svh w-full px-5 pb-8 md:max-w-md">
      <header className="flex items-center justify-between py-4">
        <div>
          <p className="font-display text-2xl font-bold tracking-tight">korttes</p>
          <p className="text-xs font-medium text-muted">{t('Espacio del trabajador')}</p>
        </div>
        <div className="flex items-center gap-2">
          <LangToggle />
          <Link
            to="/cuenta"
            aria-label={t('Cuenta y privacidad')}
            className="flex size-9 items-center justify-center rounded-full border border-hairline text-muted"
          >
            <CircleUserRound className="size-4" />
          </Link>
          <button
            type="button"
            onClick={signOut}
            aria-label={t('Cerrar sesión')}
            className="flex size-9 items-center justify-center rounded-full border border-hairline text-muted"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </header>

      {me.data.salons.length > 1 ? (
        <Field label={t('Centro de trabajo')}>
          <select
            value={selectedStylistId}
            onChange={(event) => setSelectedStylistId(event.target.value)}
            className="h-11 w-full rounded-chip border border-hairline bg-surface px-3 text-sm outline-none focus:border-ink"
          >
            {me.data.salons.map((salon) => (
              <option key={salon.stylistId} value={salon.stylistId}>
                {salon.salonName}
                {salon.isActive ? '' : ` · ${t('Inactivo')}`}
              </option>
            ))}
          </select>
        </Field>
      ) : null}

      <nav
        className="mt-4 grid rounded-[22px] border border-hairline bg-surface p-1"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      >
        {tabs.map(([id, Icon, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              'flex min-h-14 flex-col items-center justify-center gap-1 rounded-[17px] px-1 text-[10px] font-semibold transition-colors',
              tab === id ? 'bg-lime text-ink' : 'text-muted',
            )}
          >
            <Icon className="size-4" />
            {t(label)}
          </button>
        ))}
      </nav>

      <div className="mt-5">
        {tab === 'agenda' ? (
          <AgendaTab
            bookings={bookings.data?.bookings ?? []}
            loading={bookings.isLoading}
            selectedSalon={selectedMembership?.salonName}
          />
        ) : null}
        {tab === 'performance' ? (
          <PerformanceTab
            membership={selectedMembership}
            stats={stats.data}
            statsLoading={stats.isLoading}
            entries={(timeEntries.data?.entries ?? []).filter(
              (entry) => entry.stylistId === selectedStylistId,
            )}
            onChanged={() => qc.invalidateQueries({ queryKey: ['worker-time-entries'] })}
          />
        ) : null}
        {tab === 'management' && selectedMembership ? (
          <ManagementTab membership={selectedMembership} />
        ) : null}
        {tab === 'leave' ? (
          <LeaveTab
            memberships={me.data.salons}
            selectedStylistId={selectedStylistId}
            requests={leave.data?.leave ?? []}
            onChanged={() => qc.invalidateQueries({ queryKey: ['worker-leave'] })}
          />
        ) : null}
        {tab === 'profile' ? (
          <ProfileTab
            me={me.data}
            join={join}
            onChanged={() => qc.invalidateQueries({ queryKey: ['worker-me'] })}
          />
        ) : null}
      </div>
    </main>
  );
}

function AgendaTab({
  bookings,
  loading,
  selectedSalon,
}: {
  bookings: WorkerBooking[];
  loading: boolean;
  selectedSalon?: string;
}) {
  const { t } = useI18n();
  if (loading) return <PageLoader />;
  const now = Date.now();
  const filtered = selectedSalon
    ? bookings.filter((booking) => booking.salonName === selectedSalon)
    : bookings;
  const upcoming = filtered
    .filter(
      (booking) => booking.status === 'confirmed' && new Date(booking.startsAt).getTime() >= now,
    )
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  const recent = filtered
    .filter((booking) => new Date(booking.startsAt).getTime() < now)
    .slice(0, 12);
  return (
    <section>
      <h1 className="font-display text-3xl font-bold tracking-tight">{t('Mi agenda')}</h1>
      <p className="mt-1 text-sm text-muted">
        {t('Solo aparecen las citas que tienes asignadas.')}
      </p>
      <EnablePush className="mt-4" description={t('Avísame de nuevas reservas y cancelaciones')} />
      <BookingList
        title={t('Próximas')}
        bookings={upcoming}
        empty={t('No tienes próximas citas')}
      />
      {recent.length ? <BookingList title={t('Anteriores')} bookings={recent} /> : null}
    </section>
  );
}

function ManagementTab({ membership }: { membership: WorkerMembership }) {
  const { t } = useI18n();
  const [date, setDate] = useState(todayDateString());
  const query = useQuery({
    queryKey: ['worker-management', membership.stylistId, date],
    queryFn: () =>
      workerApi<TeamManagement>(
        `/salons/${membership.stylistId}/management?date=${encodeURIComponent(date)}`,
      ),
    enabled: membership.isActive && Object.values(membership.resolvedPermissions).some(Boolean),
  });

  if (query.isLoading) return <PageLoader />;
  if (!query.data) {
    return <EmptyState text={t('No tienes permisos de gestión en este negocio.')} />;
  }
  const data = query.data;
  return (
    <section>
      <h1 className="font-display text-3xl font-bold tracking-tight">{t('Vista de equipo')}</h1>
      <p className="mt-1 text-sm text-muted">
        {data.salon.name} · {t('acceso de solo consulta')}
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {Object.entries(data.permissions)
          .filter(([, allowed]) => allowed)
          .map(([permission]) => (
            <span
              key={permission}
              className="rounded-full border border-hairline bg-surface px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide"
            >
              {teamPermissionLabel(permission as keyof TeamManagement['permissions'], t)}
            </span>
          ))}
      </div>

      {data.agenda ? (
        <div className="mt-6">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-muted">{t('Agenda')}</p>
              <h2 className="font-display text-xl font-bold">{t('Todas las citas')}</h2>
            </div>
            <input
              aria-label={t('Día')}
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="h-10 max-w-36 rounded-chip border border-hairline bg-surface px-2 text-xs outline-none focus:border-ink"
            />
          </div>
          <div className="flex flex-col gap-2">
            {data.agenda.map((booking) => (
              <article
                key={booking.id}
                className="rounded-card border border-hairline bg-surface p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{booking.customerName}</p>
                    <p className="truncate text-xs text-muted">
                      {booking.serviceName} · {booking.stylistName}
                    </p>
                  </div>
                  <StatusPill status={booking.status} />
                </div>
                <p className="mt-2 text-sm font-bold tabular-nums">
                  {formatTime(booking.startsAt, data.salon.timezone)}–
                  {formatTime(booking.endsAt, data.salon.timezone)}
                </p>
              </article>
            ))}
            {!data.agenda.length ? <EmptyState text={t('No hay citas este día.')} /> : null}
          </div>
        </div>
      ) : null}

      {data.stats ? (
        <div className="mt-7">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">
            {t('Negocio · últimos 30 días')}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Metric
              icon={Scissors}
              label={t('Citas realizadas')}
              value={String(data.stats.completed)}
            />
            <Metric
              icon={TrendingUp}
              label={t('Facturación')}
              value={formatPrice(data.stats.revenueCents)}
            />
            <Metric icon={X} label={t('Cancelaciones')} value={String(data.stats.cancelled)} />
            <Metric icon={UserRound} label={t('Ausencias')} value={String(data.stats.noShows)} />
          </div>
        </div>
      ) : null}

      {data.clients ? (
        <div className="mt-7">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-muted">
                {t('Clientes')}
              </p>
              <h2 className="font-display text-xl font-bold">{t('Contactos recientes')}</h2>
            </div>
            <span className="font-display text-2xl font-bold tabular-nums">
              {data.clients.total}
            </span>
          </div>
          <div className="mt-2 flex flex-col gap-2">
            {data.clients.recent.slice(0, 12).map((client) => (
              <div
                key={client.id}
                className="flex items-center gap-3 rounded-card border border-hairline bg-surface p-3"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-lime/20 font-display font-bold">
                  {client.name.charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{client.name}</p>
                  <p className="truncate text-xs text-muted">
                    {client.phone || client.email || t('Sin datos de contacto')}
                  </p>
                </div>
              </div>
            ))}
            {!data.clients.recent.length ? <EmptyState text={t('Aún no hay clientes.')} /> : null}
          </div>
        </div>
      ) : null}

      {data.operations ? (
        <div className="mt-7">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">{t('Operaciones')}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Metric
              icon={Boxes}
              label={t('Productos activos')}
              value={String(data.operations.activeProducts)}
            />
            <Metric
              icon={Boxes}
              label={t('Stock bajo')}
              value={String(data.operations.lowStockProducts)}
            />
            <Metric
              icon={TrendingUp}
              label={t('Ventas · 30 días')}
              value={formatPrice(data.operations.salesCents)}
            />
            <Metric
              icon={BriefcaseBusiness}
              label={t('Coste de inventario')}
              value={formatPrice(data.operations.inventoryCostCents)}
            />
          </div>
        </div>
      ) : null}

      <p className="mt-7 rounded-card bg-paper p-3 text-xs leading-relaxed text-muted">
        {t(
          'Este acceso permite consultar solo las áreas autorizadas. Los ajustes del negocio, la suscripción y los permisos siguen reservados al propietario.',
        )}
      </p>
    </section>
  );
}

function BookingList({
  title,
  bookings,
  empty,
}: {
  title: string;
  bookings: WorkerBooking[];
  empty?: string;
}) {
  const { t } = useI18n();
  return (
    <div className="mt-6">
      <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{title}</h2>
      <div className="flex flex-col gap-2">
        {bookings.map((booking) => (
          <article key={booking.id} className="rounded-card border border-hairline bg-surface p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-lg font-bold">{booking.customerName}</p>
                <p className="text-sm text-muted">{booking.serviceName}</p>
              </div>
              <StatusPill status={booking.status} />
            </div>
            <p className="mt-3 text-sm font-semibold tabular-nums">
              {formatBookingDate(booking.startsAt, booking.salonTimezone)} ·{' '}
              {formatTime(booking.startsAt, booking.salonTimezone)}–
              {formatTime(booking.endsAt, booking.salonTimezone)}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {booking.salonName} · {sourceLabel(booking.source, t)}
            </p>
          </article>
        ))}
        {!bookings.length && empty ? (
          <p className="rounded-card border border-dashed border-hairline p-7 text-center text-sm text-muted">
            {empty}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function PerformanceTab({
  membership,
  stats,
  statsLoading,
  entries,
  onChanged,
}: {
  membership?: WorkerMembership;
  stats?: WorkerStats;
  statsLoading: boolean;
  entries: TimeEntry[];
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const openEntry = entries.find((entry) => !entry.clockedOutAt);
  const clock = useMutation({
    mutationFn: (action: 'in' | 'out') =>
      workerApi(action === 'in' ? '/clock-in' : '/clock-out', {
        method: 'POST',
        body: JSON.stringify({ stylistId: membership?.stylistId }),
      }),
    onSuccess: () => {
      onChanged();
      toast.success(openEntry ? tx('Jornada finalizada') : tx('Jornada iniciada'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  if (!membership) return <EmptyState text={t('Únete a un negocio para ver tu rendimiento.')} />;
  if (statsLoading || !stats) return <PageLoader />;
  const attendance = stats.stats.bookings
    ? Math.round((stats.stats.completed / stats.stats.bookings) * 100)
    : 0;
  return (
    <section>
      <h1 className="font-display text-3xl font-bold tracking-tight">{t('Rendimiento')}</h1>
      <p className="mt-1 text-sm text-muted">
        {membership.salonName} · {t('últimos 30 días')}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Metric
          icon={Scissors}
          label={t('Citas realizadas')}
          value={String(stats.stats.completed)}
        />
        <Metric
          icon={TrendingUp}
          label={t('Facturación generada')}
          value={formatPrice(stats.stats.revenueCents)}
        />
        <Metric icon={Target} label={t('Asistencia')} value={`${attendance}%`} />
        <Metric
          icon={BarChart3}
          label={t('Comisión estimada')}
          value={formatPrice(stats.stats.estimatedCommissionCents)}
        />
      </div>
      {stats.stats.targetCents ? (
        <div className="mt-3 rounded-card border border-hairline bg-surface p-4">
          <div className="flex justify-between text-sm">
            <span>{t('Objetivo mensual')}</span>
            <strong>{formatPrice(stats.stats.targetCents)}</strong>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-paper">
            <div
              className="h-full rounded-full bg-lime"
              style={{
                width: `${Math.min(100, Math.round((stats.stats.revenueCents / stats.stats.targetCents) * 100))}%`,
              }}
            />
          </div>
        </div>
      ) : null}
      <div className="mt-5 rounded-card bg-ink p-4 text-paper">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-semibold">
              {openEntry ? t('Jornada en curso') : t('Control horario')}
            </p>
            <p className="mt-0.5 text-xs text-paper/60">
              {openEntry
                ? `${t('Entrada')}: ${formatClock(openEntry.clockedInAt)}`
                : t('Registra tu entrada cuando empieces a trabajar.')}
            </p>
          </div>
          <Button
            size="sm"
            variant={openEntry ? 'outline' : 'primary'}
            disabled={clock.isPending}
            onClick={() => clock.mutate(openEntry ? 'out' : 'in')}
          >
            <Clock3 className="size-4" />
            {openEntry ? t('Salir') : t('Entrar')}
          </Button>
        </div>
      </div>
      {entries.length ? (
        <div className="mt-6">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
            {t('Últimos fichajes')}
          </h2>
          {entries.slice(0, 8).map((entry) => (
            <div
              key={entry.id}
              className="mb-2 flex items-center justify-between rounded-card border border-hairline bg-surface p-3 text-sm"
            >
              <span>{formatClock(entry.clockedInAt)}</span>
              <span className="text-muted">
                {entry.clockedOutAt ? formatClock(entry.clockedOutAt) : t('En curso')}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function LeaveTab({
  memberships,
  selectedStylistId,
  requests,
  onChanged,
}: {
  memberships: WorkerMembership[];
  selectedStylistId: string;
  requests: LeaveRequest[];
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [stylistId, setStylistId] = useState(selectedStylistId);
  const [startsOn, setStartsOn] = useState(todayDateString());
  const [endsOn, setEndsOn] = useState(todayDateString());
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (!stylistId && selectedStylistId) setStylistId(selectedStylistId);
  }, [selectedStylistId, stylistId]);
  const create = useMutation({
    mutationFn: () =>
      workerApi('/leave', {
        method: 'POST',
        body: JSON.stringify({ stylistId, startsOn, endsOn, reason: reason.trim() || null }),
      }),
    onSuccess: () => {
      onChanged();
      setOpen(false);
      setReason('');
      toast.success(tx('Solicitud enviada'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  const cancel = useMutation({
    mutationFn: (id: string) => workerApi(`/leave/${id}`, { method: 'DELETE' }),
    onSuccess: onChanged,
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  return (
    <section>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">{t('Ausencias')}</h1>
          <p className="mt-1 text-sm text-muted">
            {t('Solicita vacaciones, permisos o días libres.')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lime"
        >
          <Palmtree className="size-4" />
        </button>
      </div>
      <div className="mt-5 flex flex-col gap-2">
        {requests.map((request) => {
          const salon = memberships.find((item) => item.stylistId === request.stylistId);
          return (
            <article
              key={request.id}
              className="rounded-card border border-hairline bg-surface p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">
                    {request.startsOn} – {request.endsOn}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {salon?.salonName}
                    {request.reason ? ` · ${request.reason}` : ''}
                  </p>
                </div>
                <LeaveStatus status={request.status} />
              </div>
              {request.status === 'pending' ? (
                <button
                  type="button"
                  disabled={cancel.isPending}
                  onClick={() => cancel.mutate(request.id)}
                  className="mt-3 text-xs font-semibold text-coral underline"
                >
                  {t('Cancelar solicitud')}
                </button>
              ) : null}
            </article>
          );
        })}
        {!requests.length ? <EmptyState text={t('No tienes ausencias solicitadas.')} /> : null}
      </div>
      {open ? (
        <Sheet title={t('Nueva ausencia')} onClose={() => setOpen(false)}>
          <Field label={t('Centro de trabajo')}>
            <select
              className="h-12 w-full rounded-chip border border-hairline bg-surface px-3"
              value={stylistId}
              onChange={(event) => setStylistId(event.target.value)}
            >
              {memberships
                .filter((membership) => membership.isActive)
                .map((membership) => (
                  <option key={membership.stylistId} value={membership.stylistId}>
                    {membership.salonName}
                  </option>
                ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field
              label={t('Desde')}
              type="date"
              min={todayDateString()}
              value={startsOn}
              onChange={(event) => {
                setStartsOn(event.target.value);
                if (event.target.value > endsOn) setEndsOn(event.target.value);
              }}
            />
            <Field
              label={t('Hasta')}
              type="date"
              min={startsOn}
              value={endsOn}
              onChange={(event) => setEndsOn(event.target.value)}
            />
          </div>
          <Field
            label={t('Motivo')}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <Button
            size="lg"
            disabled={!stylistId || endsOn < startsOn || create.isPending}
            onClick={() => create.mutate()}
          >
            {t('Enviar solicitud')}
          </Button>
        </Sheet>
      ) : null}
    </section>
  );
}

function ProfileTab({
  me,
  join,
  onChanged,
}: {
  me: WorkerMe;
  join: ReturnType<typeof useMutation<{ salonName: string }, Error, string>>;
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(me.worker.name ?? '');
  const [code, setCode] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const save = useMutation({
    mutationFn: () =>
      workerApi('/me', { method: 'PATCH', body: JSON.stringify({ name: name.trim() }) }),
    onSuccess: () => {
      onChanged();
      toast.success(tx('Cambios guardados'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  const upload = useMutation({
    mutationFn: (file: File) => workerUpload('/me/photo', file),
    onSuccess: () => {
      onChanged();
      toast.success(tx('Foto actualizada'));
    },
    onError: () => toast.error(tx('No se ha podido subir la imagen')),
  });
  function submitJoin(event: FormEvent) {
    event.preventDefault();
    if (!code.trim()) return;
    join.mutate(code.trim(), { onSuccess: () => setCode('') });
  }
  return (
    <section>
      <h1 className="font-display text-3xl font-bold tracking-tight">{t('Mi perfil')}</h1>
      <div className="mt-5 flex items-center gap-4 rounded-card border border-hairline bg-surface p-4">
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink text-paper"
        >
          {me.worker.photoUrl ? (
            <img src={me.worker.photoUrl} alt="" className="size-full object-cover" />
          ) : (
            <UserRound className="size-8" />
          )}
          <span className="absolute inset-x-0 bottom-0 flex h-7 items-center justify-center bg-ink/70">
            <Camera className="size-3.5" />
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{me.worker.name || t('Trabajador')}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {t('Esta foto y nombre los verán tus clientes.')}
          </p>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) upload.mutate(file);
            event.currentTarget.value = '';
          }}
        />
      </div>
      <div className="mt-4 rounded-card border border-hairline bg-surface p-4">
        <Field
          label={t('Nombre profesional')}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Button
          variant="outline"
          className="mt-3 w-full"
          disabled={!name.trim() || save.isPending}
          onClick={() => save.mutate()}
        >
          {t('Guardar perfil')}
        </Button>
      </div>
      <div className="mt-4 rounded-card bg-ink p-4 text-paper">
        <p className="text-xs font-semibold uppercase tracking-wide text-paper/60">
          {t('Mi UID profesional')}
        </p>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(me.worker.uid);
            toast.success(tx('Copiado'));
          }}
          className="mt-1 flex items-center gap-2"
        >
          <span className="font-display text-3xl font-bold tracking-[0.18em]">{me.worker.uid}</span>
          <Copy className="size-4 text-paper/60" />
        </button>
        <p className="mt-1 text-xs text-paper/60">
          {t('Tu UID no cambia aunque cambies de negocio.')}
        </p>
      </div>
      <form
        onSubmit={submitJoin}
        className="mt-5 rounded-card border border-hairline bg-surface p-4"
      >
        <p className="font-semibold">{t('Unirme con una invitación')}</p>
        <p className="mt-0.5 mb-3 text-xs text-muted">
          {t('Introduce el código que te ha dado el negocio.')}
        </p>
        <div className="flex gap-2">
          <input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder={t('Código de invitación')}
            className="h-11 min-w-0 flex-1 rounded-chip border border-hairline bg-surface px-3 text-sm outline-none focus:border-ink"
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            className="shrink-0"
            disabled={!code.trim() || join.isPending}
          >
            <LogIn className="size-4" />
            {t('Unirme')}
          </Button>
        </div>
      </form>
      <div className="mt-6">
        <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
          {t('Mis centros')}
        </h2>
        {me.salons.map((salon) => (
          <div
            key={salon.stylistId}
            className="mb-2 flex items-center justify-between rounded-card border border-hairline bg-surface p-3"
          >
            <div>
              <p className="font-semibold">{salon.salonName}</p>
              <p className="text-xs text-muted">{roleLabel(salon.role, t)}</p>
            </div>
            {!salon.isActive ? (
              <span className="text-xs font-semibold text-muted">{t('Inactivo')}</span>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Scissors;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-card border border-hairline bg-surface p-4">
      <Icon className="size-4 text-muted" />
      <p className="mt-4 font-display text-2xl font-bold">{value}</p>
      <p className="mt-0.5 text-xs text-muted">{label}</p>
    </div>
  );
}

function StatusPill({ status }: { status: WorkerBooking['status'] }) {
  const { t } = useI18n();
  const labels = {
    confirmed: t('Confirmada'),
    cancelled: t('Cancelada'),
    no_show: t('Ausencia'),
    completed: t('Realizada'),
  };
  return (
    <span
      className={cn(
        'rounded-full px-2 py-1 text-[10px] font-bold uppercase',
        status === 'completed'
          ? 'bg-lime/20'
          : status === 'confirmed'
            ? 'bg-paper'
            : 'bg-coral/10 text-coral',
      )}
    >
      {labels[status]}
    </span>
  );
}

function LeaveStatus({ status }: { status: LeaveRequest['status'] }) {
  const { t } = useI18n();
  const labels = {
    pending: t('Pendiente'),
    approved: t('Aprobada'),
    rejected: t('Rechazada'),
    cancelled: t('Cancelada'),
  };
  return (
    <span
      className={cn(
        'rounded-full px-2 py-1 text-[10px] font-bold uppercase',
        status === 'approved'
          ? 'bg-lime/20'
          : status === 'pending'
            ? 'bg-paper'
            : 'bg-coral/10 text-coral',
      )}
    >
      {labels[status]}
    </span>
  );
}

function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50">
      <button
        type="button"
        aria-label={t('Cerrar')}
        onClick={onClose}
        className="absolute inset-0"
      />
      <section className="safe-bottom relative max-h-[calc(100svh-1rem)] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-paper p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 items-center justify-center rounded-full border border-hairline"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="flex flex-col gap-3">{children}</div>
      </section>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <p className="rounded-card border border-dashed border-hairline p-7 text-center text-sm text-muted">
      {text}
    </p>
  );
}

function formatBookingDate(value: string, timezone: string): string {
  return new Intl.DateTimeFormat(currentLocale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: timezone,
  }).format(new Date(value));
}
function formatClock(value: string): string {
  return new Intl.DateTimeFormat(currentLocale(), {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}
function sourceLabel(source: WorkerBooking['source'], t: (key: string) => string): string {
  return {
    online: t('Reserva online'),
    phone: t('Llamada'),
    walk_in: t('Sin cita'),
    admin: t('Añadida por el negocio'),
  }[source];
}
function roleLabel(role: WorkerMembership['role'], t: (key: string) => string): string {
  return { worker: t('Trabajador'), manager: t('Responsable'), receptionist: t('Recepción') }[role];
}

function teamPermissionLabel(
  permission: keyof WorkerMembership['resolvedPermissions'],
  t: (key: string) => string,
): string {
  return {
    agenda: t('Agenda'),
    clients: t('Clientes'),
    stats: t('Estadísticas'),
    operations: t('Operaciones'),
  }[permission];
}
