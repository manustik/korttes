import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight, Phone, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import type { AgendaBooking, Stylist } from '@/lib/types';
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
  const qc = useQueryClient();

  const stylistsQuery = useQuery({
    queryKey: ['stylists'],
    queryFn: () => adminApi<{ stylists: Stylist[] }>('/stylists'),
  });
  const bookingsQuery = useQuery({
    queryKey: ['bookings', date],
    queryFn: () => adminApi<{ bookings: AgendaBooking[] }>(`/bookings?date=${date}`),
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
          {bookingsQuery.isLoading ? (
            <PageLoader />
          ) : (
            <DayGrid
              stylists={stylists}
              bookings={bookingsQuery.data?.bookings ?? []}
              onSelect={setSheet}
            />
          )}
        </>
      )}

      {sheet ? (
        <BookingSheet
          booking={sheet}
          onClose={() => setSheet(null)}
          onCancel={() => cancelMutation.mutate(sheet.id)}
          onNoShow={(v) => noShowMutation.mutate({ id: sheet.id, value: v })}
        />
      ) : null}
    </main>
  );
}

function DayGrid({
  stylists,
  bookings,
  onSelect,
}: {
  stylists: Stylist[];
  bookings: AgendaBooking[];
  onSelect: (b: AgendaBooking) => void;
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
  for (const b of visible) {
    const s = new Date(b.startsAt);
    const e = new Date(b.endsAt);
    startHour = Math.min(startHour, s.getHours());
    endHour = Math.max(endHour, e.getHours() + (e.getMinutes() > 0 ? 1 : 0));
  }
  const hours = Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i);
  const totalH = (endHour - startHour) * HOUR_PX;

  const bodyH = totalH + GRID_PAD * 2;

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
            <div className="relative" style={{ height: bodyH }}>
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
                      onClick={() => onSelect(b)}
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
}: {
  booking: AgendaBooking;
  onClose: () => void;
  onCancel: () => void;
  onNoShow: (value: boolean) => void;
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
            <button
              type="button"
              onClick={onCancel}
              className="h-11 rounded-full border border-hairline text-[15px] font-medium text-coral hover:bg-coral-soft"
            >
              {t('Cancelar la cita')}
            </button>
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
