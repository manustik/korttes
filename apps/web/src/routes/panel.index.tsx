import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight, Phone, UserRoundPlus, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { PageLoader } from '@/components/ui/spinner';
import { ApiError, adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import type { AgendaBooking, Service, Stylist, TimeBlockDto } from '@/lib/types';
import { addDays, cn, formatPrice, formatTime, todayDateString } from '@/lib/utils';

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
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [slotMenu, setSlotMenu] = useState<{ stylistId: string; time: string } | null>(null);
  const [blockSlot, setBlockSlot] = useState<{ stylistId: string; time: string } | null>(null);
  const [moving, setMoving] = useState<AgendaBooking | null>(null);
  const [completing, setCompleting] = useState<AgendaBooking | null>(null);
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
  const completeMutation = useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      paymentState: 'unpaid' | 'partial' | 'paid';
      paymentMethod: 'cash' | 'card' | 'transfer' | 'bizum' | 'other' | 'pack' | 'gift_card' | null;
      amountPaidCents: number;
      tipCents: number;
      invoiceNumber: string | null;
    }) =>
      adminApi(`/bookings/${id}/complete`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bookings'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
      qc.invalidateQueries({ queryKey: ['analytics'] });
      qc.invalidateQueries({ queryKey: ['operations-products'] });
      setCompleting(null);
      toast.success(tx('Cita completada'));
    },
    onError: () => toast.error(tx('No se ha podido completar la cita')),
  });

  const createMutation = useMutation({
    mutationFn: (body: NewBookingInput) =>
      adminApi('/bookings', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bookings'] });
      qc.invalidateQueries({ queryKey: ['crm-clients'] });
      setNewSlot(null);
      setWalkInOpen(false);
      toast.success(tx('Cita creada'));
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (err.message === 'slot_taken') {
          toast.error(tx('Ese hueco no está disponible'));
          return;
        }
        if (err.message === 'no_walk_in_slot') {
          toast.error(tx('No quedan huecos disponibles hoy para ese servicio y profesional'));
          return;
        }
        if (err.message === 'no_combo_stylist') {
          toast.error(tx('Ningún profesional disponible puede realizar todos los servicios'));
          return;
        }
        if (err.message === 'stylist_not_allowed') {
          toast.error(tx('El profesional seleccionado no realiza este servicio'));
          return;
        }
      }
      toast.error(tx('Ha habido un error'));
    },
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
      <header className="flex items-center justify-between gap-3 px-5 py-4">
        <h1 className="font-display text-3xl font-bold tracking-tight">{t('Agenda')}</h1>
        <div className="ml-auto flex rounded-full border border-hairline p-0.5 text-xs font-semibold">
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
        <button
          type="button"
          onClick={() => setWalkInOpen(true)}
          aria-label={t('Añadir cliente sin cita')}
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lime text-ink shadow-sm"
        >
          <UserRoundPlus className="size-4.5" />
        </button>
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
          onComplete={() => {
            setCompleting(sheet);
            setSheet(null);
          }}
        />
      ) : null}

      {completing ? (
        <CompleteBookingSheet
          booking={completing}
          pending={completeMutation.isPending}
          onClose={() => setCompleting(null)}
          onComplete={(body) => completeMutation.mutate({ id: completing.id, ...body })}
        />
      ) : null}

      {newSlot ? (
        <NewBookingSheet
          stylists={stylists}
          slot={newSlot}
          date={date}
          pending={createMutation.isPending}
          onClose={() => setNewSlot(null)}
          onCreate={(data) =>
            createMutation.mutate({
              ...data,
              mode: 'custom',
              date,
              time: newSlot.time,
              stylistId: newSlot.stylistId,
            })
          }
        />
      ) : null}

      {walkInOpen ? (
        <NewBookingSheet
          stylists={stylists}
          slot={null}
          date={todayDateString()}
          pending={createMutation.isPending}
          onClose={() => setWalkInOpen(false)}
          onCreate={(data) => createMutation.mutate({ ...data, mode: 'next', source: 'walk_in' })}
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

  // Map a vertical tap inside a column body to a 5-minute slot time ("HH:MM").
  function tapTime(clientY: number, bodyTop: number): string {
    const y = clientY - bodyTop - GRID_PAD;
    let total = startHour * 60 + Math.round((y / HOUR_PX) * 12) * 5;
    total = Math.max(startHour * 60, Math.min(endHour * 60 - 5, total));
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
            {/* biome-ignore lint/a11y: tap-to-create on the grid; bookings inside stay keyboard-accessible */}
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
                  const height = Math.max(18, ((e.getTime() - s.getTime()) / 60000 / 60) * HOUR_PX);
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
  onComplete,
}: {
  booking: AgendaBooking;
  onClose: () => void;
  onCancel: () => void;
  onNoShow: (value: boolean) => void;
  onMove: () => void;
  onComplete: () => void;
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
            <>
              <button
                type="button"
                onClick={onComplete}
                className="h-11 rounded-full bg-lime font-display text-[15px] font-bold text-ink"
              >
                {t('Completar cita')}
              </button>
              <button
                type="button"
                onClick={() => onNoShow(true)}
                className="h-11 rounded-full border border-hairline text-[15px] font-medium text-coral hover:bg-coral-soft"
              >
                {t('No se presentó')}
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function CompleteBookingSheet({
  booking,
  pending,
  onClose,
  onComplete,
}: {
  booking: AgendaBooking;
  pending: boolean;
  onClose: () => void;
  onComplete: (body: {
    paymentState: 'unpaid' | 'partial' | 'paid';
    paymentMethod: 'cash' | 'card' | 'transfer' | 'bizum' | 'other' | 'pack' | 'gift_card' | null;
    amountPaidCents: number;
    tipCents: number;
    invoiceNumber: string | null;
  }) => void;
}) {
  const { t } = useI18n();
  const [paymentState, setPaymentState] = useState<'unpaid' | 'partial' | 'paid'>('paid');
  const [paymentMethod, setPaymentMethod] = useState<
    'cash' | 'card' | 'transfer' | 'bizum' | 'other' | 'pack' | 'gift_card'
  >('cash');
  const [amount, setAmount] = useState((booking.priceCents / 100).toFixed(2));
  const [tip, setTip] = useState('0');
  const [invoice, setInvoice] = useState('');

  function changePaymentState(value: 'unpaid' | 'partial' | 'paid') {
    setPaymentState(value);
    if (value === 'unpaid') setAmount('0');
    if (value === 'paid') setAmount((booking.priceCents / 100).toFixed(2));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50">
      <button
        type="button"
        aria-label={t('Cerrar')}
        onClick={onClose}
        className="absolute inset-0"
      />
      <section className="safe-bottom relative max-h-[calc(100svh-1rem)] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-paper p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-muted">
              {t('Finalizar servicio')}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold">{booking.customerName}</h2>
            <p className="mt-0.5 text-sm text-muted">
              {booking.serviceName} · {formatPrice(booking.priceCents)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-hairline bg-surface"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="mt-5 flex flex-col gap-3">
          <Field label={t('Estado del cobro')}>
            <select
              value={paymentState}
              onChange={(event) =>
                changePaymentState(event.target.value as 'unpaid' | 'partial' | 'paid')
              }
              className="h-12 w-full rounded-chip border border-hairline bg-surface px-3 text-[15px] outline-none focus:border-ink"
            >
              <option value="paid">{t('Cobrado')}</option>
              <option value="partial">{t('Cobro parcial')}</option>
              <option value="unpaid">{t('Pendiente de cobro')}</option>
            </select>
          </Field>
          {paymentState !== 'unpaid' ? (
            <Field label={t('Método de cobro')}>
              <select
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value as typeof paymentMethod)}
                className="h-12 w-full rounded-chip border border-hairline bg-surface px-3 text-[15px] outline-none focus:border-ink"
              >
                <option value="cash">{t('Efectivo')}</option>
                <option value="card">{t('Tarjeta')}</option>
                <option value="transfer">{t('Transferencia')}</option>
                <option value="bizum">Bizum</option>
                <option value="pack">{t('Bono o pack')}</option>
                <option value="gift_card">{t('Tarjeta regalo')}</option>
                <option value="other">{t('Otro')}</option>
              </select>
            </Field>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <Field
              label={t('Importe cobrado (€)')}
              type="number"
              min="0"
              step="0.01"
              value={amount}
              disabled={paymentState === 'unpaid'}
              onChange={(event) => setAmount(event.target.value)}
            />
            <Field
              label={t('Propina (€)')}
              type="number"
              min="0"
              step="0.01"
              value={tip}
              onChange={(event) => setTip(event.target.value)}
            />
          </div>
          <Field
            label={t('Número de factura o ticket')}
            value={invoice}
            onChange={(event) => setInvoice(event.target.value)}
          />
          <p className="rounded-card bg-surface p-3 text-xs leading-relaxed text-muted">
            {t('Korttes registra el cobro, pero no procesa ni mueve el dinero del cliente.')}
          </p>
          <Button
            size="lg"
            disabled={pending || Number(amount) < 0 || Number(tip) < 0}
            onClick={() =>
              onComplete({
                paymentState,
                paymentMethod: paymentState === 'unpaid' ? null : paymentMethod,
                amountPaidCents: Math.round(Number(amount || 0) * 100),
                tipCents: Math.round(Number(tip || 0) * 100),
                invoiceNumber: invoice.trim() || null,
              })
            }
          >
            {pending ? t('Guardando…') : t('Completar cita')}
          </Button>
        </div>
      </section>
    </div>
  );
}

interface AgendaClientOption {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
}

interface NewBookingInput {
  serviceId: string;
  optionIds?: string[];
  stylistId?: string;
  mode: 'custom' | 'now' | 'next';
  date?: string;
  time?: string;
  salonClientId?: string;
  customerName?: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  source: 'phone' | 'walk_in' | 'admin';
  intakeResponse?: string | null;
}

function NewBookingSheet({
  stylists,
  slot,
  date,
  pending,
  onClose,
  onCreate,
}: {
  stylists: Stylist[];
  slot: { stylistId: string; time: string } | null;
  date: string;
  pending: boolean;
  onClose: () => void;
  onCreate: (data: Omit<NewBookingInput, 'mode'>) => void;
}) {
  const { t } = useI18n();
  const [serviceId, setServiceId] = useState('');
  const [optionIds, setOptionIds] = useState<string[]>([]);
  const [salonClientId, setSalonClientId] = useState('');
  const [stylistId, setStylistId] = useState('');
  const [source, setSource] = useState<'phone' | 'walk_in' | 'admin'>(slot ? 'phone' : 'walk_in');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [intakeResponse, setIntakeResponse] = useState('');
  const servicesQuery = useQuery({
    queryKey: ['services'],
    queryFn: () => adminApi<{ services: Service[] }>('/services'),
  });
  const clientsQuery = useQuery({
    queryKey: ['crm-clients', 'agenda'],
    queryFn: () => adminApi<{ clients: AgendaClientOption[] }>('/crm/clients?segment=all'),
  });
  const services = (servicesQuery.data?.services ?? []).filter(
    (service) =>
      service.isActive &&
      (!slot || !service.stylistIds?.length || service.stylistIds.includes(slot.stylistId)),
  );
  const selectedService = services.find((service) => service.id === serviceId);
  const variants =
    selectedService?.options.filter((option) => option.kind === 'variant' && option.isActive) ?? [];
  const extras =
    selectedService?.options.filter((option) => option.kind === 'extra' && option.isActive) ?? [];
  const selectedVariant = variants.find((option) => optionIds.includes(option.id));
  const selectedExtras = extras.filter((option) => optionIds.includes(option.id));
  const estimatedDuration =
    (selectedVariant?.durationMinutes ?? selectedService?.durationMinutes ?? 0) +
    selectedExtras.reduce((sum, option) => sum + option.durationMinutes, 0);
  const estimatedPrice =
    (selectedVariant?.priceCents ?? selectedService?.priceCents ?? 0) +
    selectedExtras.reduce((sum, option) => sum + option.priceCents, 0);
  const availableStylists = stylists.filter(
    (stylist) =>
      stylist.isActive &&
      stylist.allowWalkIns &&
      (!selectedService?.stylistIds?.length || selectedService.stylistIds.includes(stylist.id)),
  );
  const stylistName = slot
    ? (stylists.find((stylist) => stylist.id === slot.stylistId)?.name ?? '')
    : '';
  const selectedClient = (clientsQuery.data?.clients ?? []).find(
    (client) => client.id === salonClientId,
  );
  const valid = Boolean(
    serviceId &&
      (salonClientId || name.trim().length >= 2) &&
      (slot || availableStylists.some((stylist) => stylist.id === stylistId)),
  );

  function selectService(id: string) {
    setServiceId(id);
    const service = services.find((item) => item.id === id);
    if (
      !slot &&
      stylistId &&
      service?.stylistIds?.length &&
      !service.stylistIds.includes(stylistId)
    ) {
      setStylistId('');
    }
    const defaultVariant = service?.options.find(
      (option) => option.kind === 'variant' && option.isActive && option.isDefault,
    );
    setOptionIds(defaultVariant ? [defaultVariant.id] : []);
  }

  function selectClient(id: string) {
    setSalonClientId(id);
    const client = (clientsQuery.data?.clients ?? []).find((item) => item.id === id);
    if (client) {
      setName(client.name);
      setPhone(client.phone ?? '');
      setEmail(client.email ?? '');
    } else {
      setName('');
      setPhone('');
      setEmail('');
    }
  }

  function toggleExtra(id: string) {
    setOptionIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button
        type="button"
        aria-label={t('Cerrar')}
        onClick={onClose}
        className="absolute inset-0 bg-ink/40"
      />
      <div className="relative max-h-[calc(100svh-1rem)] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-surface p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Cerrar')}
          className="absolute right-4 top-4 text-muted hover:text-ink"
        >
          <X className="size-5" />
        </button>
        <p className="font-display text-xl font-bold">
          {slot ? t('Nueva cita') : t('Añadir cliente sin cita')}
        </p>
        <p className="mt-0.5 pr-8 text-sm tabular-nums text-muted">
          {slot
            ? `${date} · ${slot.time} · ${stylistName}`
            : t('Se asignará el siguiente hueco disponible')}
        </p>

        <div className="mt-4 flex flex-col gap-3">
          <Field label={t('Servicio')}>
            <select
              className="h-12 w-full rounded-chip border border-hairline bg-surface px-3 text-[15px] outline-none focus:border-ink"
              value={serviceId}
              onChange={(event) => selectService(event.target.value)}
            >
              <option value="">{t('Selecciona…')}</option>
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name} · {service.durationMinutes} min
                </option>
              ))}
            </select>
          </Field>

          {variants.length > 0 ? (
            <OptionGroup label={t('Variante')}>
              {variants.map((option) => (
                <OptionChoice
                  key={option.id}
                  label={option.name}
                  detail={`${option.durationMinutes} min · ${(option.priceCents / 100).toFixed(2)} €`}
                  checked={optionIds.includes(option.id)}
                  type="radio"
                  onChange={() =>
                    setOptionIds((current) => [
                      option.id,
                      ...current.filter((id) => extras.some((extra) => extra.id === id)),
                    ])
                  }
                />
              ))}
            </OptionGroup>
          ) : null}

          {extras.length > 0 ? (
            <OptionGroup label={t('Extras')}>
              {extras.map((option) => (
                <OptionChoice
                  key={option.id}
                  label={option.name}
                  detail={`+${option.durationMinutes} min · +${(option.priceCents / 100).toFixed(2)} €`}
                  checked={optionIds.includes(option.id)}
                  type="checkbox"
                  onChange={() => toggleExtra(option.id)}
                />
              ))}
            </OptionGroup>
          ) : null}

          {!slot ? (
            <Field label={t('Profesional')}>
              <select
                className="h-12 w-full rounded-chip border border-hairline bg-surface px-3 text-[15px] outline-none focus:border-ink"
                value={stylistId}
                onChange={(event) => setStylistId(event.target.value)}
              >
                <option value="">{t('Selecciona…')}</option>
                {availableStylists.map((stylist) => (
                  <option key={stylist.id} value={stylist.id}>
                    {stylist.name}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}

          <Field label={t('Cliente existente')}>
            <select
              className="h-12 w-full rounded-chip border border-hairline bg-surface px-3 text-[15px] outline-none focus:border-ink"
              value={salonClientId}
              onChange={(event) => selectClient(event.target.value)}
            >
              <option value="">{t('Crear cliente nuevo')}</option>
              {(clientsQuery.data?.clients ?? []).map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                  {client.phone ? ` · ${client.phone}` : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={t('Nombre')}
            value={name}
            disabled={Boolean(selectedClient)}
            onChange={(event) => setName(event.target.value)}
          />
          <Field
            label={t('Teléfono')}
            type="tel"
            value={phone}
            disabled={Boolean(selectedClient)}
            onChange={(event) => setPhone(event.target.value)}
          />
          <Field
            label={t('Correo electrónico')}
            type="email"
            value={email}
            disabled={Boolean(selectedClient)}
            onChange={(event) => setEmail(event.target.value)}
          />

          {selectedService?.intakePrompt ? (
            <Field label={selectedService.intakePrompt}>
              <textarea
                rows={3}
                maxLength={1200}
                value={intakeResponse}
                onChange={(event) => setIntakeResponse(event.target.value)}
                className="w-full rounded-chip border border-hairline bg-surface p-3 text-[15px] outline-none focus:border-ink"
              />
            </Field>
          ) : null}

          {slot ? (
            <Field label={t('Origen')}>
              <select
                className="h-12 w-full rounded-chip border border-hairline bg-surface px-3 text-[15px] outline-none focus:border-ink"
                value={source}
                onChange={(event) => setSource(event.target.value as 'phone' | 'walk_in' | 'admin')}
              >
                <option value="phone">{t('Llamada')}</option>
                <option value="walk_in">{t('Sin cita')}</option>
                <option value="admin">{t('Añadida por el negocio')}</option>
              </select>
            </Field>
          ) : null}

          {selectedService ? (
            <div className="flex items-center justify-between rounded-card bg-paper px-4 py-3 text-sm">
              <span>{estimatedDuration} min</span>
              <span className="font-display font-bold">{(estimatedPrice / 100).toFixed(2)} €</span>
            </div>
          ) : null}
          <Button
            size="lg"
            className="mt-1"
            disabled={!valid || pending}
            onClick={() =>
              onCreate({
                serviceId,
                optionIds,
                ...(slot ? {} : { stylistId }),
                ...(salonClientId
                  ? { salonClientId }
                  : {
                      customerName: name.trim(),
                      customerPhone: phone.trim() || null,
                      customerEmail: email.trim() || null,
                    }),
                source,
                intakeResponse: intakeResponse.trim() || null,
              })
            }
          >
            {pending ? t('Creando…') : t('Crear la cita')}
          </Button>
        </div>
      </div>
    </div>
  );
}

function OptionGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-semibold tracking-wide text-ink">{label}</p>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

function OptionChoice({
  label,
  detail,
  checked,
  type,
  onChange,
}: {
  label: string;
  detail: string;
  checked: boolean;
  type: 'radio' | 'checkbox';
  onChange: () => void;
}) {
  return (
    <label className="flex min-h-12 items-center gap-3 rounded-chip border border-hairline px-3 py-2">
      <input type={type} checked={checked} onChange={onChange} className="accent-lime" />
      <span className="min-w-0 flex-1 text-sm font-medium">{label}</span>
      <span className="shrink-0 text-xs text-muted">{detail}</span>
    </label>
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
