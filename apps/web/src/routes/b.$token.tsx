import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { CalendarDays, Check, MapPin, Phone, Scissors } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { LangToggle } from '@/components/ui/lang-toggle';
import { PageLoader } from '@/components/ui/spinner';
import { publicApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import type { BookingDetail } from '@/lib/types';
import { useScreenTheme } from '@/lib/use-screen-theme';
import { cn, formatPrice, formatTime } from '@/lib/utils';

export const Route = createFileRoute('/b/$token')({
  validateSearch: (search: Record<string, unknown>): { new?: boolean } => ({
    ...(search.new === true || search.new === 'true' ? { new: true } : {}),
  }),
  component: ManageBookingPage,
});

/**
 * Public booking-management screen reached via the unique cancel-token link
 * shown right after booking. Possession of the token is enough to view and
 * cancel the booking without going through the account.
 */
function ManageBookingPage() {
  const { token } = Route.useParams();
  const { new: isNew } = Route.useSearch();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);

  const bookingQuery = useQuery({
    queryKey: ['booking', token],
    queryFn: () => publicApi<{ booking: BookingDetail }>(`/bookings/${token}`),
    retry: false,
  });

  const cancelMutation = useMutation({
    mutationFn: () => publicApi(`/bookings/${token}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      setConfirming(false);
      queryClient.invalidateQueries({ queryKey: ['booking', token] });
    },
    onError: () => toast.error(tx('Ha habido un error')),
  });

  // Drive the document theme before any early return (rules of hooks). Only
  // the just-confirmed statement screen is dark; loading/404/manage are light.
  const loaded = bookingQuery.data?.booking;
  useScreenTheme(
    isNew &&
      loaded != null &&
      loaded.status !== 'cancelled' &&
      new Date(loaded.startsAt).getTime() >= Date.now()
      ? 'dark'
      : 'light',
  );

  if (bookingQuery.isLoading) return <PageLoader />;
  if (bookingQuery.isError || !bookingQuery.data) {
    return (
      <main className="flex min-h-svh flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="font-display text-5xl font-bold">404</p>
        <p className="text-muted">{tx('No hemos encontrado esta reserva')}</p>
      </main>
    );
  }

  const { booking } = bookingQuery.data;
  const cancelled = booking.status === 'cancelled';
  const past = new Date(booking.startsAt).getTime() < Date.now();
  const dateLabel = new Intl.DateTimeFormat(currentLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(booking.salon ? { timeZone: booking.salon.timezone } : {}),
  }).format(new Date(booking.startsAt));

  // Just-confirmed → dark statement moment. Manage view → light.
  const dark = Boolean(isNew) && !cancelled && !past;

  return (
    <main
      className={cn(
        'safe-top safe-bottom mx-auto flex min-h-svh w-full md:max-w-md flex-col px-5',
        dark && 'bg-ink text-surface',
      )}
    >
      <header className="flex items-center justify-between py-5">
        <span className="font-display text-2xl font-bold tracking-tight">korttes</span>
        <LangToggle />
      </header>

      <section className="flex flex-1 flex-col justify-center pb-10">
        {dark ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.8, filter: 'blur(6px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            transition={{ duration: 0.5, type: 'spring' }}
            className="mb-6 flex flex-col items-center gap-3 text-center"
          >
            <span className="flex size-16 items-center justify-center rounded-full bg-lime text-on-lime">
              <Check className="size-8" strokeWidth={3} />
            </span>
            <h1 className="font-display text-4xl font-bold uppercase tracking-tight">
              {t('¡Reserva confirmada!')}
            </h1>
            <p className="max-w-xs text-sm text-muted">
              {t('Guarda este enlace para ver o cancelar tu cita')}
            </p>
          </motion.div>
        ) : (
          <h1 className="mb-6 text-center font-display text-3xl font-bold uppercase tracking-tight">
            {cancelled ? t('Cita cancelada') : t('Tu cita')}
          </h1>
        )}

        <motion.article
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.15 }}
          className={cn(
            'rounded-card border p-5',
            dark ? 'border-hairline-dark bg-ink-soft' : 'border-hairline bg-surface',
            cancelled && 'opacity-60',
          )}
        >
          {booking.salon ? (
            <div className={cn('border-b pb-4', dark ? 'border-hairline-dark' : 'border-hairline')}>
              <p className="font-display text-2xl font-bold tracking-tight">{booking.salon.name}</p>
              {booking.salon.address ? (
                <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                  <MapPin className="size-3.5 shrink-0" />
                  {booking.salon.address}
                </p>
              ) : null}
              {booking.salon.phone ? (
                <a
                  href={`tel:${booking.salon.phone}`}
                  className={cn(
                    'mt-1 flex items-center gap-1.5 text-sm font-medium',
                    dark ? 'text-lime' : 'text-ink',
                  )}
                >
                  <Phone className="size-3.5 shrink-0" />
                  {booking.salon.phone}
                </a>
              ) : null}
            </div>
          ) : null}

          <dl className="flex flex-col gap-3 pt-4">
            <div className="flex items-center gap-3">
              <CalendarDays className={cn('size-4.5', dark ? 'text-lime' : 'text-ink')} />
              <div>
                <dt className="sr-only">date</dt>
                <dd className="text-[15px] font-medium capitalize">{dateLabel}</dd>
                <dd className="text-sm text-muted tabular-nums">
                  {formatTime(booking.startsAt, booking.salon?.timezone)} –{' '}
                  {formatTime(booking.endsAt, booking.salon?.timezone)}
                </dd>
              </div>
            </div>
            {booking.service ? (
              <div className="flex items-center gap-3">
                <Scissors className={cn('size-4.5', dark ? 'text-lime' : 'text-ink')} />
                <div>
                  <dd className="text-[15px] font-medium">{booking.service.name}</dd>
                  <dd className="text-sm text-muted">
                    {booking.stylist ? `${t('con')} ${booking.stylist.name} · ` : ''}
                    {formatPrice(booking.service.priceCents)}
                  </dd>
                </div>
              </div>
            ) : null}
          </dl>

          {cancelled ? (
            <p className="mt-4 rounded-chip bg-coral-soft px-3 py-2 text-center text-sm font-bold text-coral">
              {t('Cancelada')}
            </p>
          ) : past ? (
            <p className="mt-4 rounded-chip bg-paper-soft px-3 py-2 text-center text-sm text-muted">
              {t('Esta cita ya ha pasado')}
            </p>
          ) : null}
        </motion.article>

        {!cancelled && !past ? (
          <div className="mt-5">
            {confirming ? (
              <div
                className={cn(
                  'flex flex-col gap-2.5 rounded-card border p-4',
                  dark ? 'border-coral/40 bg-coral/10' : 'border-coral/30 bg-coral-soft/60',
                )}
              >
                <p className="text-center text-[15px] font-medium">
                  {t('¿Seguro que quieres cancelar la cita?')}
                </p>
                <div className="flex gap-2.5">
                  <Button
                    variant="outline"
                    className={cn(
                      'flex-1',
                      dark && 'border-white/25 text-surface hover:bg-white/5',
                    )}
                    onClick={() => setConfirming(false)}
                  >
                    {t('No, volver')}
                  </Button>
                  <Button
                    variant="danger"
                    className="flex-1"
                    disabled={cancelMutation.isPending}
                    onClick={() => cancelMutation.mutate()}
                  >
                    {t('Sí, cancelar')}
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="danger" className="w-full" onClick={() => setConfirming(true)}>
                {t('Cancelar la reserva')}
              </Button>
            )}
          </div>
        ) : null}

        {cancelled && booking.salon ? (
          <Link
            to="/$slug"
            params={{ slug: booking.salon.slug }}
            className="mt-5 flex h-12 items-center justify-center rounded-full bg-lime font-display font-bold tracking-tight text-on-lime hover:brightness-95"
          >
            {t('Reserva otra hora')}
          </Link>
        ) : null}
      </section>
    </main>
  );
}
