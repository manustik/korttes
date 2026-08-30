import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { Check, ChevronLeft, Clock3, MoveRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { PageLoader, Spinner } from '@/components/ui/spinner';
import { ApiError, meApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import { supabase } from '@/lib/supabase';
import { addDays, cn, formatPrice, todayDateString } from '@/lib/utils';

interface RescheduleResponse {
  date: string;
  booking: { id: string; startsAt: string; endsAt: string };
  salon: { name: string; timezone: string };
  service: { name: string; durationMinutes: number; priceCents: number };
  stylists: { id: string; name: string }[];
  slots: { time: string; stylistIds: string[] }[];
}

export const Route = createFileRoute('/mis-reservas_/$id/mover')({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: '/login', search: { next: '/mis-reservas' } });
  },
  component: RescheduleBookingPage,
});

function RescheduleBookingPage() {
  const { id } = Route.useParams();
  const { t } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [date, setDate] = useState(todayDateString());
  const [stylistId, setStylistId] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['reschedule-booking', id, date],
    queryFn: () =>
      meApi<RescheduleResponse>(`/bookings/${id}/reschedule?date=${encodeURIComponent(date)}`),
    retry: false,
  });

  useEffect(() => {
    const stylists = query.data?.stylists ?? [];
    if (stylists.length === 1) setStylistId(stylists[0]?.id ?? null);
  }, [query.data]);

  const availableTimes = useMemo(() => {
    if (!stylistId) return [];
    return (query.data?.slots ?? []).filter((slot) => slot.stylistIds.includes(stylistId));
  }, [query.data, stylistId]);

  const move = useMutation({
    mutationFn: () =>
      meApi(`/bookings/${id}/reschedule`, {
        method: 'POST',
        body: JSON.stringify({ date, stylistId, time }),
      }),
    onSuccess: async () => {
      // The bookings screen is unmounted here. Refetch its inactive cache before
      // navigating so it never flashes the previous appointment time.
      await queryClient.refetchQueries({ queryKey: ['my-bookings'], type: 'all' });
      toast.success(tx('Cita reprogramada'));
      navigate({ to: '/mis-reservas' });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.message === 'slot_taken') {
        toast.error(tx('Ese hueco acaba de ocuparse'));
        setTime(null);
        query.refetch();
      } else if (error instanceof ApiError && error.message === 'modification_window_closed') {
        toast.error(tx('Ya ha pasado el límite para hacer cambios online'));
        navigate({ to: '/mis-reservas' });
      } else if (error instanceof ApiError && error.message === 'stylist_daily_limit') {
        toast.error(tx('Has alcanzado el límite diario con este profesional'));
      } else {
        toast.error(tx('No se ha podido mover la cita'));
      }
    },
  });

  if (query.isLoading && !query.data) return <PageLoader />;
  if (query.isError || !query.data) {
    return (
      <main className="safe-top safe-bottom mx-auto flex min-h-svh w-full max-w-md flex-col items-center justify-center px-6 text-center">
        <p className="font-display text-3xl font-bold">{t('No se puede mover esta cita')}</p>
        <p className="mt-2 text-[15px] text-muted">
          {t('Puede que haya pasado el límite de cambios o que la cita ya no esté activa.')}
        </p>
        <Link to="/mis-reservas" className="mt-6 font-bold underline underline-offset-4">
          {t('Volver a mis reservas')}
        </Link>
      </main>
    );
  }

  const data = query.data;
  const dateOptions = Array.from({ length: 14 }, (_, index) => addDays(todayDateString(), index));
  const rawDateLabel = new Intl.DateTimeFormat(currentLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(`${date}T12:00:00`));
  const newDateLabel = rawDateLabel.charAt(0).toUpperCase() + rawDateLabel.slice(1);

  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-svh w-full flex-col bg-paper md:max-w-md">
      <header className="flex items-center gap-3 px-5 py-5">
        <Link
          to="/mis-reservas"
          aria-label={t('Volver')}
          className="flex size-11 items-center justify-center rounded-full border border-hairline bg-surface"
        >
          <ChevronLeft className="size-5" />
        </Link>
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-muted">{data.salon.name}</p>
          <h1 className="font-display text-2xl font-bold">{t('Mover cita')}</h1>
        </div>
      </header>

      <div className="flex flex-1 flex-col px-5 pb-6">
        <section className="relative overflow-hidden rounded-card bg-ink p-4 text-paper">
          <div className="absolute -right-6 -top-8 size-28 rounded-full border-[18px] border-lime/20" />
          <div className="relative flex items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-paper/55">{t('Tu nueva cita')}</p>
              <p className="mt-1 font-display text-xl font-bold">{newDateLabel}</p>
              <p className="mt-1 text-sm text-paper/70">
                {data.service.name} · {formatPrice(data.service.priceCents)}
              </p>
            </div>
            <div className="flex size-12 items-center justify-center rounded-full bg-lime text-ink">
              {time ? <Check className="size-5" /> : <MoveRight className="size-5" />}
            </div>
          </div>
          {time ? (
            <p className="relative mt-4 border-t border-paper/15 pt-3 font-display text-3xl font-bold tabular-nums">
              {time}
              <span className="ml-2 text-sm font-medium text-paper/60">
                {data.stylists.find((stylist) => stylist.id === stylistId)?.name}
              </span>
            </p>
          ) : null}
        </section>

        <StepLabel number="01" label={t('Elige el día')} />
        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
          {dateOptions.map((option) => {
            const value = new Date(`${option}T12:00:00`);
            return (
              <button
                key={option}
                type="button"
                onClick={() => {
                  setDate(option);
                  setStylistId(null);
                  setTime(null);
                }}
                className={cn(
                  'flex w-14 shrink-0 flex-col items-center rounded-2xl border py-2.5',
                  date === option
                    ? 'border-ink bg-ink text-paper'
                    : 'border-hairline bg-surface text-ink',
                )}
              >
                <span className="text-[10px] uppercase tracking-wide opacity-65">
                  {new Intl.DateTimeFormat(currentLocale(), { weekday: 'short' }).format(value)}
                </span>
                <span className="font-display text-xl font-bold">{value.getDate()}</span>
              </button>
            );
          })}
        </div>
        <label className="mt-2 flex items-center justify-between rounded-xl border border-hairline bg-surface px-3 py-2 text-sm text-muted">
          <span>{t('Otra fecha')}</span>
          <input
            type="date"
            min={todayDateString()}
            max={addDays(todayDateString(), 60)}
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              setStylistId(null);
              setTime(null);
            }}
            className="bg-transparent text-[16px] font-semibold text-ink outline-none"
          />
        </label>

        <StepLabel number="02" label={t('Elige profesional')} />
        {query.isFetching ? (
          <div className="flex h-12 items-center justify-center">
            <Spinner />
          </div>
        ) : data.stylists.length === 0 ? (
          <p className="rounded-xl border border-dashed border-hairline p-4 text-sm text-muted">
            {t('No hay profesionales disponibles este día')}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {data.stylists.map((stylist) => (
              <button
                key={stylist.id}
                type="button"
                onClick={() => {
                  setStylistId(stylist.id);
                  setTime(null);
                }}
                className={cn(
                  'min-h-11 rounded-full border px-4 text-sm font-semibold',
                  stylistId === stylist.id
                    ? 'border-lime bg-lime text-ink'
                    : 'border-hairline bg-surface',
                )}
              >
                {stylist.name}
              </button>
            ))}
          </div>
        )}

        <StepLabel number="03" label={t('Elige la hora')} />
        {!stylistId ? (
          <p className="rounded-xl bg-surface p-4 text-sm text-muted">
            {t('Primero elige quién te atenderá.')}
          </p>
        ) : availableTimes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-hairline p-4 text-sm text-muted">
            {t('No quedan horas con este profesional')}
          </p>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {availableTimes.map((slot) => (
              <button
                key={slot.time}
                type="button"
                onClick={() => setTime(slot.time)}
                className={cn(
                  'min-h-11 rounded-full border text-sm font-bold tabular-nums',
                  time === slot.time
                    ? 'border-ink bg-ink text-paper'
                    : 'border-hairline bg-surface',
                )}
              >
                {slot.time}
              </button>
            ))}
          </div>
        )}

        <div className="sticky bottom-0 z-20 -mx-5 mt-7 bg-gradient-to-t from-paper via-paper via-[80%] to-transparent px-5 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] pt-7">
          <Button
            size="lg"
            disabled={!stylistId || !time || move.isPending}
            onClick={() => move.mutate()}
            className="w-full"
          >
            {move.isPending ? (
              <Spinner />
            ) : (
              <>
                <Clock3 className="size-4" />
                {t('Confirmar nueva hora')}
              </>
            )}
          </Button>
          <p className="mt-2 text-center text-xs text-muted">
            {t('Tu cita actual se mantiene hasta que confirmes el cambio.')}
          </p>
        </div>
      </div>
    </main>
  );
}

function StepLabel({ number, label }: { number: string; label: string }) {
  return (
    <div className="mb-2 mt-6 flex items-center gap-2">
      <span className="font-display text-xs font-bold text-muted">{number}</span>
      <span className="font-display text-sm font-bold uppercase tracking-wide">{label}</span>
      <span className="h-px flex-1 bg-hairline" />
    </div>
  );
}
