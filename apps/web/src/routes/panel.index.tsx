import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight, Phone, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi, ApiError } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import type { AgendaBooking, Service, Stylist, TimeBlockDto } from '@/lib/types';
import { addDays, cn, formatTime, todayDateString } from '@/lib/utils';

const HOUR_PX = 56;
// Breathing room above the first hour line and below the last so the
// vertically-centred hour labels aren't clipped at the grid edges.
const GRID_PAD = 12;

export const Route = createFileRoute('/panel/')({
  validateSearch: (search: Record<string, unknown>): { date?: string } => ({
    ...(typeof search.date === 'string' ? { date: search.date } : {}),
  }),
  component: AgendaPage,
});

function AgendaPage() {
  const { t } = useI18n();
  const { date: dateParam } = Route.useSearch();
  const navigate = Route.useNavigate();
  const date = dateParam ?? todayDateString();
  const [view, setView] = useState<'day' | 'month'>('day');
  const [sheet, setSheet] = useState<AgendaBooking | null>(null);
  const [newSlot, setNewSlot] = useState<{ stylistId: string; time: string } | null>(null);
  const [slotMenu, setSlotMenu] = useState<{ stylistId: string; time: string } | null>(null);
  const [blockSlot, setBlockSlot] = useState<{ stylistId: string; time: string } | null>(null);
  const [moving, setMoving] = useState<AgendaBooking | null>(null);
  const qc = useQueryClient();

  const stylistsQuery = useQuery({
    queryKey: ['stylists'],
    queryFn: () => adminApi<{ stylists: Stylist[] }>('/stylists'),
  });
  const bookingsQuery = useQuery({
    queryKey: ['bookings', date],
    queryFn: () => adminApi<{ bookings: AgendaBooking[] }>(`/bookings?date=${date}`),
  });
  const blocksQuery = useQuery({
    queryKey: ['time-blocks', date],
    queryFn: () => adminApi<{ blocks: TimeBlockDto[] }>(`/time-blocks?date=${date}`),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => adminApi(`/bookings/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bookings', date] });
      setSheet(null);
    },
    onError: () => toast.error(tx('Ha habido un error')),
  });
  const noShowMutation = useMutation({
    mutationFn: ({ id, value }: { id: string; value: boolean }) =>
      adminApi(`/bookings/${id}/no-show`, { method: 'POST', body: JSON.stringify({ value }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bookings', date] });
      setSheet(null);
    },
    onError: () => toast.error(tx('Ha habido un error')),
  });

  const createMutation = useMutation({
    mutationFn: (b: {
      serviceId: string;
      stylistId: string;
      time: string;
      customerName: string;
      customerPhone: string;
    }) => adminApi('/bookings', { method: 'POST', body: JSON.stringify({ ...b, date }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bookings', date] });
      setNewSlot(null);
      toast.success(tx('Cita creada'));
    },
    onError: (err) =>
      toast.error(
        err instanceof ApiError && err.message === 'slot_taken'
          ? tx('Ese hueco no está disponible')
          : tx('Ha habido un error'),
      ),
  });
  const moveMutation = useMutation({
    mutationFn: ({ id, stylistId, time }: { id: string; stylistId: string; time: string }) =>
      adminApi(`/bookings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ date, time, stylistId }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bookings', date] });
      setMoving(null);
      toast.success(tx('Cita movida'));
    },
    onError: (err) =>
      toast.error(
        err instanceof ApiError && err.message === 'slot_taken'
          ? tx('Ese hueco no está disponible')
          : tx('Ha habido un error'),
      ),
  });

  const blockCreateMutation = useMutation({
    mutationFn: (b: { stylistId?: string; startTime: string; endTime: string; reason?: string }) =>
      adminApi('/time-blocks', { method: 'POST', body: JSON.stringify({ ...b, date }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['time-blocks', date] });
      setBlockSlot(null);
      toast.success(tx('Hueco bloqueado'));
    },
    onError: (err) =>
      toast.error(
        err instanceof ApiError && err.message === 'has_bookings'
          ? tx('Hay una cita en ese hueco')
          : tx('Ha habido un error'),
      ),
  });
  const blockDeleteMutation = useMutation({
    mutationFn: (id: string) => adminApi(`/time-blocks/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['time-blocks', date] }),
    onError: () => toast.error(tx('Ha habido un error')),
  });

  function onEmptyTap(stylistId: string, time: string) {
    if (moving) {
      moveMutation.mutate({ id: moving.id, stylistId, time });
      return;
    }
    setSlotMenu({ stylistId, time });
  }

  function setDate(next: string) {
    navigate({ search: { date: next } });
  }

  const stylists = (stylistsQuery.data?.stylists ?? []).filter((s) => s.isActive);
  const dayLabel = new Intl.DateTimeFormat(currentLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(`${date}T12:00:00`));

  return (
    <main className="safe-top flex h-full flex-col overflow-hidden">
      <header className="flex items-center justify-between px-5 py-4">
        <h1 className="font-display text-3xl font-bold tracking-tight">{t('Agenda')}</h1>
        <div className="flex rounded-full border border-hairline p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setView('day')}
            className={cn(
              'rounded-full px-3 py-1',
              view === 'day' ? 'bg-ink text-paper' : 'text-muted',
            )}
          >
            {t('Día')}
          </button>
          <button
            type="button"
            onClick={() => setView('month')}
            className={cn(
              'rounded-full px-3 py-1',
              view === 'month' ? 'bg-ink text-paper' : 'text-muted',
            )}
          >
            {t('Mes')}
          </button>
        </div>
      </header>

      {view === 'month' ? (
        <MonthView
          initialMonth={date.slice(0, 7)}
          onPick={(d) => {
            setDate(d);
            setView('day');
          }}
        />
      ) : (
        <>
          <div className="mx-5 flex items-center justify-between rounded-card border border-hairline bg-surface px-2 py-2">
            <button
              type="button"
              aria-label="previous day"
              onClick={() => setDate(addDays(date, -1))}
              className="flex size-9 items-center justify-center rounded-full hover:bg-paper-soft"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => setDate(todayDateString())}
              className="text-[15px] font-medium capitalize"
            >
              {dayLabel}
            </button>
            <button
              type="button"
              aria-label="next day"
              onClick={() => setDate(addDays(date, 1))}
              className="flex size-9 items-center justify-center rounded-full hover:bg-paper-soft"
            >
              <ChevronRight className="size-5" />
            </button>
          </div>
          {moving ? (
            <div className="mx-5 mt-2 flex items-center justify-between gap-2 rounded-card bg-ink px-4 py-2.5 text-paper">
              <span className="text-sm font-medium">{t('Toca un hueco para mover la cita')}</span>
              <button
                type="button"
                onClick={() => setMoving(null)}
                className="shrink-0 text-sm font-semibold underline"
              >
                {t('Cancelar')}
              </button>
            </div>
          ) : null}
          {bookingsQuery.isLoading ? (
            <PageLoader />
          ) : (
            <DayGrid
              stylists={stylists}
              bookings={bookingsQuery.data?.bookings ?? []}
              blocks={blocksQuery.data?.blocks ?? []}
              onSelect={setSheet}
              onEmptyTap={onEmptyTap}
              onBlockTap={(b) => {
                if (window.confirm(tx('¿Quitar este bloqueo?'))) blockDeleteMutation.mutate(b.id);
              }}
              moving={Boolean(moving)}
            />
          )}
        </>
      )}

      {slotMenu ? (
        <SlotMenuSheet
          onClose={() => setSlotMenu(null)}
          onNew={() => {
            setNewSlot(slotMenu);
            setSlotMenu(null);
          }}
          onBlock={() => {
            setBlockSlot(slotMenu);
            setSlotMenu(null);
          }}
        />
      ) : null}

      {blockSlot ? (
        <BlockSheet
          stylists={stylists}
          slot={blockSlot}
          pending={blockCreateMutation.isPending}
          onClose={() => setBlockSlot(null)}
          onCreate={(data) =>
            blockCreateMutation.mutate({
              startTime: blockSlot.time,
              ...data,
            })
          }
        />
      ) : null}

      {sheet ? (
        <BookingSheet
          booking={sheet}
          onClose={() => setSheet(null)}
          onCancel={() => cancelMutation.mutate(sheet.id)}
          onNoShow={(v) => noShowMutation.mutate({ id: sheet.id, value: v })}
          onMove={() => {
            setMoving(sheet);
            setSheet(null);
          }}
        />
      ) : null}

      {newSlot ? (
        <NewBookingSheet
          stylists={stylists}
          slot={newSlot}
          pending={createMutation.isPending}
          onClose={() => setNewSlot(null)}
          onCreate={(data) => createMutation.mutate({ ...data, ...newSlot })}
        />
      ) : null}
    </main>
  );
}

function DayGrid({
  stylists,
  bookings,
  blocks,
  onSelect,
  onEmptyTap,
  onBlockTap,
  moving,
}: {
  stylists: Stylist[];
  bookings: AgendaBooking[];
  blocks: TimeBlockDto[];
  onSelect: (b: AgendaBooking) => void;
  onEmptyTap: (stylistId: string, time: string) => void;
  onBlockTap: (b: TimeBlockDto) => void;
  moving: boolean;
}) {
  const { t } = useI18n();
  const visible = bookings.filter((b) => b.status !== 'cancelled');

  if (stylists.length === 0) {
    return (
      <div className="px-5 py-14 text-center text-[15px] text-muted">
        {t('Aún no tienes equipo')}
      </div>
    );
  }

  let startHour = 8;
  let endHour = 21;
  for (const b of [...visible, ...blocks]) {
    const s = new Date(b.startsAt);
    const e = new Date(b.endsAt);
    startHour = Math.min(startHour, s.getHours());
    endHour = Math.max(endHour, e.getHours() + (e.getMinutes() > 0 ? 1 : 0));
  }
  const hours = Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i);
  const totalH = (endHour - startHour) * HOUR_PX;

  const bodyH = totalH + GRID_PAD * 2;

  // Map a vertical tap inside a column body to a 15-min slot time ("HH:MM").
  function tapTime(clientY: number, bodyTop: number): string {
    const y = clientY - bodyTop - GRID_PAD;
    let total = startHour * 60 + Math.round((y / HOUR_PX) * 4) * 15;
    total = Math.max(startHour * 60, Math.min(endHour * 60 - 15, total));
    const hh = Math.floor(total / 60);
    const mm = total % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
      <div className="flex" style={{ minWidth: 48 + stylists.length * 110 }}>
        <div className="sticky left-0 z-20 w-12 shrink-0 bg-paper">
          <div className="sticky top-0 z-20 h-9 bg-paper" />
          <div className="relative" style={{ height: bodyH }}>
            {hours.map((h) => (
              <div
                key={h}
                className="absolute right-1.5 -translate-y-1/2 text-[10px] tabular-nums text-muted"
                style={{ top: GRID_PAD + (h - startHour) * HOUR_PX }}
              >
                {h}:00
              </div>
            ))}
          </div>
        </div>

        {stylists.map((st) => (
          <div key={st.id} className="min-w-[110px] flex-1 border-l border-hairline">
            <div className="sticky top-0 z-10 flex h-9 items-center justify-center truncate border-b border-hairline bg-paper px-1 text-xs font-semibold">
              {st.name}
            </div>
            {/* biome-ignore lint/a11y/useKeyWithClickEvents: tap-to-create on the grid; bookings inside stay keyboard-accessible */}
            <div
              className={cn('relative cursor-pointer', moving && 'bg-lime/5')}
              style={{ height: bodyH }}
              onClick={(e) =>
                onEmptyTap(st.id, tapTime(e.clientY, e.currentTarget.getBoundingClientRect().top))
              }
            >
              {hours.map((h) => (
                <div
                  key={h}
                  className="absolute inset-x-0 border-t border-hairline/60"
                  style={{ top: GRID_PAD + (h - startHour) * HOUR_PX }}
                />
              ))}
              {visible
                .filter((b) => b.stylistId === st.id)
                .map((b) => {
                  const s = new Date(b.startsAt);
                  const e = new Date(b.endsAt);
                  const top =
                    GRID_PAD +
                    ((s.getHours() * 60 + s.getMinutes() - startHour * 60) / 60) * HOUR_PX;
                  const height = Math.max(18, ((e.getTime() - s.getTime()) / 60000 / 60) * HOUR_PX);
                  const noShow = b.status === 'no_show';
                  return (
                    <button
                      type="button"
                      key={b.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect(b);
                      }}
                      style={{ top, height }}
                      className={cn(
                        'absolute inset-x-0.5 overflow-hidden rounded-md border px-1 py-0.5 text-left text-[11px] leading-tight',
                        noShow
                          ? 'border-coral/40 bg-coral-soft text-coral'
                          : 'border-lime bg-lime/15 text-ink',
                      )}
                    >
                      <span className="block font-semibold tabular-nums">
                        {formatTime(b.startsAt)}
                      </span>
                      <span className="block truncate">{b.customerName}</span>
                    </button>
                  );
                })}
              {blocks
                .filter((blk) => blk.stylistId === st.id || blk.stylistId === null)
                .map((blk) => {
                  const s = new Date(blk.startsAt);
                  const e = new Date(blk.endsAt);
                  const top =
                    GRID_PAD +
                    ((s.getHours() * 60 + s.getMinutes() - startHour * 60) / 60) * HOUR_PX;
                  const height = Math.max(
                    18,
                    ((e.getTime() - s.getTime()) / 60000 / 60) * HOUR_PX,
                  );
                  return (
                    <button
                      type="button"
                      key={blk.id}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onBlockTap(blk);
                      }}
                      style={{
                        top,
                        height,
                        backgroundImage:
                          'repeating-linear-gradient(45deg, rgba(110,110,103,0.14) 0 6px, transparent 6px 12px)',
                      }}
                      className="absolute inset-x-0.5 overflow-hidden rounded-md border border-hairline bg-paper-soft px-1 py-0.5 text-left text-[11px] leading-tight text-muted"
                    >
                      <span className="block truncate font-medium">
                        {blk.reason || t('Bloqueado')}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function MonthView({
  initialMonth,
  onPick,
}: {
  initialMonth: string;
  onPick: (date: string) => void;
}) {
  const [month, setMonth] = useState(initialMonth);
  const monthQuery = useQuery({
    queryKey: ['bookings-month', month],
    queryFn: () =>
      adminApi<{ days: { date: string; count: number }[] }>(`/bookings/month?month=${month}`),
  });
  const counts = new Map((monthQuery.data?.days ?? []).map((d) => [d.date, d.count]));

  const [y, m] = month.split('-').map(Number);
  const yy = y ?? 1970;
  const mm = m ?? 1;
  const first = new Date(Date.UTC(yy, mm - 1, 1));
  const firstDow = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const today = todayDateString();

  const monthLabel = new Intl.DateTimeFormat(currentLocale(), {
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(yy, mm - 1, 1)));
  const weekdayLabels = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(currentLocale(), { weekday: 'short' }).format(
      new Date(Date.UTC(2024, 0, 1 + i)),
    ),
  );
  const shift = (delta: number) => {
    const d = new Date(Date.UTC(yy, mm - 1 + delta, 1));
    setMonth(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  };

  return (
    <div className="px-5">
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          aria-label="previous month"
          onClick={() => shift(-1)}
          className="flex size-9 items-center justify-center rounded-full hover:bg-paper-soft"
        >
          <ChevronLeft className="size-5" />
        </button>
        <span className="text-[15px] font-medium capitalize">{monthLabel}</span>
        <button
          type="button"
          aria-label="next month"
          onClick={() => shift(1)}
          className="flex size-9 items-center justify-center rounded-full hover:bg-paper-soft"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>
      <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold uppercase text-muted">
        {weekdayLabels.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const ds = `${month}-${String(d).padStart(2, '0')}`;
          const count = counts.get(ds) ?? 0;
          const isToday = ds === today;
          return (
            <button
              type="button"
              key={ds}
              style={d === 1 ? { gridColumnStart: firstDow + 1 } : undefined}
              onClick={() => onPick(ds)}
              className={cn(
                'flex aspect-square flex-col items-center justify-center rounded-xl border',
                isToday ? 'border-ink' : 'border-hairline',
              )}
            >
              <span className="text-sm tabular-nums">{d}</span>
              {count > 0 ? (
                <span className="mt-0.5 text-[10px] font-bold tabular-nums text-ink">{count}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function BookingSheet({
  booking,
  onClose,
  onCancel,
  onNoShow,
  onMove,
}: {
  booking: AgendaBooking;
  onClose: () => void;
  onCancel: () => void;
  onNoShow: (value: boolean) => void;
  onMove: () => void;
}) {
  const { t } = useI18n();
  const future = new Date(booking.startsAt).getTime() > Date.now();
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button
        type="button"
        aria-label={t('Cierra')}
        onClick={onClose}
        className="absolute inset-0 bg-ink/40"
      />
      <div className="relative w-full max-w-md rounded-t-card bg-surface p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Cierra')}
          className="absolute right-4 top-4 text-muted hover:text-ink"
        >
          <X className="size-5" />
        </button>
        <p className="font-display text-xl font-bold tabular-nums">
          {formatTime(booking.startsAt)} – {formatTime(booking.endsAt)}
        </p>
        <p className="mt-1 text-[15px] font-medium">{booking.customerName}</p>
        <p className="text-sm text-muted">
          {booking.serviceName} · {booking.stylistName}
        </p>

        <div className="mt-4 flex flex-col gap-2">
          <a
            href={`tel:${booking.customerPhone}`}
            className="flex h-11 items-center justify-center gap-2 rounded-full bg-lime font-display text-[15px] font-bold text-on-lime"
          >
            <Phone className="size-4" />
            {booking.customerPhone}
          </a>
          {future ? (
            <>
              <button
                type="button"
                onClick={onMove}
                className="h-11 rounded-full border border-hairline text-[15px] font-medium text-ink hover:bg-paper-soft"
              >
                {t('Mover cita')}
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="h-11 rounded-full border border-hairline text-[15px] font-medium text-coral hover:bg-coral-soft"
              >
                {t('Cancelar la cita')}
              </button>
            </>
          ) : booking.status === 'no_show' ? (
            <button
              type="button"
              onClick={() => onNoShow(false)}
              className="h-11 rounded-full border border-hairline text-[15px] font-medium text-muted hover:bg-paper-soft"
            >
              {t('Deshacer')}
            </button>
          ) : booking.status === 'confirmed' ? (
            <button
              type="button"
              onClick={() => onNoShow(true)}
              className="h-11 rounded-full border border-hairline text-[15px] font-medium text-coral hover:bg-coral-soft"
            >
              {t('No se presentó')}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function NewBookingSheet({
  stylists,
  slot,
  pending,
  onClose,
  onCreate,
}: {
  stylists: Stylist[];
  slot: { stylistId: string; time: string };
  pending: boolean;
  onClose: () => void;
  onCreate: (data: { serviceId: string; customerName: string; customerPhone: string }) => void;
}) {
  const { t } = useI18n();
  const [serviceId, setServiceId] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const servicesQuery = useQuery({
    queryKey: ['services'],
    queryFn: () => adminApi<{ services: Service[] }>('/services'),
  });
  const services = (servicesQuery.data?.services ?? []).filter((s) => s.isActive);
  const stylistName = stylists.find((s) => s.id === slot.stylistId)?.name ?? '';
  const valid = serviceId && name.trim().length >= 2 && phone.trim().length >= 6;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button
        type="button"
        aria-label={t('Cierra')}
        onClick={onClose}
        className="absolute inset-0 bg-ink/40"
      />
      <div className="relative w-full max-w-md rounded-t-card bg-surface p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Cierra')}
          className="absolute right-4 top-4 text-muted hover:text-ink"
        >
          <X className="size-5" />
        </button>
        <p className="font-display text-xl font-bold">{t('Nueva cita')}</p>
        <p className="mt-0.5 text-sm tabular-nums text-muted">
          {slot.time} · {stylistName}
        </p>

        <div className="mt-4 flex flex-col gap-3">
          <Field label={t('Servicio')}>
            <select
              className="h-12 w-full rounded-chip border border-hairline bg-surface px-3 text-[15px] outline-none focus:border-ink"
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
            >
              <option value="">{t('Selecciona…')}</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.durationMinutes} min
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('Nombre')} value={name} onChange={(e) => setName(e.target.value)} />
          <Field
            label={t('Teléfono')}
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Button
            size="lg"
            className="mt-1"
            disabled={!valid || pending}
            onClick={() =>
              onCreate({ serviceId, customerName: name.trim(), customerPhone: phone.trim() })
            }
          >
            {pending ? t('Creando…') : t('Crear la cita')}
          </Button>
        </div>
      </div>
    </div>
  );
}

function SlotMenuSheet({
  onClose,
  onNew,
  onBlock,
}: {
  onClose: () => void;
  onNew: () => void;
  onBlock: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button
        type="button"
        aria-label={t('Cierra')}
        onClick={onClose}
        className="absolute inset-0 bg-ink/40"
      />
      <div className="relative w-full max-w-md rounded-t-card bg-surface p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <div className="flex flex-col gap-2">
          <Button size="lg" onClick={onNew}>
            {t('Nueva cita')}
          </Button>
          <button
            type="button"
            onClick={onBlock}
            className="h-11 rounded-full border border-hairline text-[15px] font-medium text-ink hover:bg-paper-soft"
          >
            {t('Bloquear hueco')}
          </button>
        </div>
      </div>
    </div>
  );
}

function BlockSheet({
  stylists,
  slot,
  pending,
  onClose,
  onCreate,
}: {
  stylists: Stylist[];
  slot: { stylistId: string; time: string };
  pending: boolean;
  onClose: () => void;
  onCreate: (data: { stylistId?: string; endTime: string; reason?: string }) => void;
}) {
  const { t } = useI18n();
  const [minutes, setMinutes] = useState(60);
  const [reason, setReason] = useState('');
  const [wholeSalon, setWholeSalon] = useState(false);
  const stylistName = stylists.find((s) => s.id === slot.stylistId)?.name ?? '';

  const [h, m] = slot.time.split(':').map(Number);
  const endTotal = (h ?? 0) * 60 + (m ?? 0) + minutes;
  const endTime = `${String(Math.floor(endTotal / 60) % 24).padStart(2, '0')}:${String(
    endTotal % 60,
  ).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button
        type="button"
        aria-label={t('Cierra')}
        onClick={onClose}
        className="absolute inset-0 bg-ink/40"
      />
      <div className="relative w-full max-w-md rounded-t-card bg-surface p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Cierra')}
          className="absolute right-4 top-4 text-muted hover:text-ink"
        >
          <X className="size-5" />
        </button>
        <p className="font-display text-xl font-bold">{t('Bloquear hueco')}</p>
        <p className="mt-0.5 text-sm tabular-nums text-muted">
          {slot.time} – {endTime} · {wholeSalon ? t('Todo el salón') : stylistName}
        </p>

        <div className="mt-4 flex flex-col gap-3">
          <div>
            <p className="mb-1.5 text-sm font-medium">{t('Duración')}</p>
            <div className="flex gap-2">
              {[30, 60, 90, 120].map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => setMinutes(min)}
                  className={cn(
                    'flex-1 rounded-chip border py-2 text-sm font-semibold transition-colors',
                    minutes === min ? 'border-ink bg-ink text-paper' : 'border-hairline text-muted',
                  )}
                >
                  {min < 60 ? `${min}m` : `${min / 60}h`}
                </button>
              ))}
            </div>
          </div>
          <Field
            label={t('Motivo (opcional)')}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <button
            type="button"
            role="switch"
            aria-checked={wholeSalon}
            onClick={() => setWholeSalon(!wholeSalon)}
            className="flex items-center justify-between gap-3 rounded-card border border-hairline bg-surface px-4 py-3"
          >
            <span className="text-[15px] font-medium">{t('Bloquear todo el salón')}</span>
            <span
              className={cn(
                'relative h-7 w-12 shrink-0 rounded-full transition-colors',
                wholeSalon ? 'bg-lime' : 'bg-line',
              )}
            >
              <span
                className={cn(
                  'absolute top-1 size-5 rounded-full shadow transition-all',
                  wholeSalon ? 'left-6 bg-ink' : 'left-1 bg-white',
                )}
              />
            </span>
          </button>
          <Button
            size="lg"
            className="mt-1"
            disabled={pending}
            onClick={() =>
              onCreate({
                stylistId: wholeSalon ? undefined : slot.stylistId,
                endTime,
                reason: reason.trim() || undefined,
              })
            }
          >
            {pending ? t('Guardando…') : t('Bloquear')}
          </Button>
        </div>
      </div>
    </div>
  );
}
