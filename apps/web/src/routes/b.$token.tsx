import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { CalendarDays, Check, MapPin, Phone, Scissors, UserRound } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { LangToggle } from '@/components/ui/lang-toggle';
import { PageLoader } from '@/components/ui/spinner';
import { customerApi, publicApi } from '@/lib/api';
import { currentLocale, tx, useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import type { BookingDetail } from '@/lib/types';
import { cn, formatPrice, formatTime } from '@/lib/utils';

export const Route = createFileRoute('/b/$token')({
  validateSearch: (search: Record<string, unknown>): { new?: boolean } => ({
    ...(search.new === true || search.new === 'true' ? { new: true } : {}),
  }),
  component: ManageBookingPage,
});

function ManageBookingPage() {
  const { token } = Route.useParams();
  const { new: isNew } = Route.useSearch();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [claimed, setClaimed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(async ({ data }) => {
      if (cancelled) return;
      setHasSession(Boolean(data.session));
      if (data.session) {
        try {
          await customerApi('/claim', {
            method: 'POST',
            body: JSON.stringify({ cancelToken: token }),
          });
          if (!cancelled) setClaimed(true);
        } catch {
          // Linked to another account or transient error — not blocking.
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  function signInWithGoogle() {
    supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(`/b/${token}`)}`,
      },
    });
  }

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
    onError: () => toast.error(tx('Hi ha hagut un error')),
  });

  if (bookingQuery.isLoading) return <PageLoader />;
  if (bookingQuery.isError || !bookingQuery.data) {
    return (
      <main className="flex min-h-svh flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="font-display text-5xl font-bold">404</p>
        <p className="text-muted">{tx('No hem trobat aquesta reserva')}</p>
      </main>
    );
  }

  const { booking } = bookingQuery.data;
  const cancelled = booking.status === 'cancelled';
  const past = new Date(booking.startsAt).getTime() < Date.now();
  const startDate = new Date(booking.startsAt);
  const dateLabel = new Intl.DateTimeFormat(currentLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(booking.salon ? { timeZone: booking.salon.timezone } : {}),
  }).format(startDate);

  // Just-confirmed → dark statement moment. Manage view → light.
  const dark = Boolean(isNew) && !cancelled && !past;

  return (
    <main
      className={cn(
        'safe-top safe-bottom mx-auto flex min-h-svh max-w-md flex-col px-5',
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
              {t('Reserva confirmada!')}
            </h1>
            <p className="max-w-xs text-sm text-muted">
              {t('Guarda aquest enllaç per veure o cancel·lar la teva cita')}
            </p>
          </motion.div>
        ) : (
          <h1 className="mb-6 text-center font-display text-3xl font-bold uppercase tracking-tight">
            {cancelled ? t('Cita cancel·lada') : t('La teva cita')}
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
                    {booking.stylist ? `${t('amb')} ${booking.stylist.name} · ` : ''}
                    {formatPrice(booking.service.priceCents)}
                  </dd>
                </div>
              </div>
            ) : null}
          </dl>

          {cancelled ? (
            <p className="mt-4 rounded-chip bg-coral-soft px-3 py-2 text-center text-sm font-bold text-coral">
              {t('Cancel·lada')}
            </p>
          ) : past ? (
            <p className="mt-4 rounded-chip bg-paper-soft px-3 py-2 text-center text-sm text-muted">
              {t('Aquesta cita ja ha passat')}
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
                  {t('Segur que vols cancel·lar la cita?')}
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
                    {t('No, torna')}
                  </Button>
                  <Button
                    variant="danger"
                    className="flex-1"
                    disabled={cancelMutation.isPending}
                    onClick={() => cancelMutation.mutate()}
                  >
                    {t('Sí, cancel·la')}
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="danger" className="w-full" onClick={() => setConfirming(true)}>
                {t('Cancel·la la reserva')}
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
            {t('Reserva una altra hora')}
          </Link>
        ) : null}

        {hasSession === false && !cancelled ? (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.3 }}
            className={cn(
              'mt-5 flex flex-col gap-3 rounded-card border p-4',
              dark ? 'border-hairline-dark bg-ink-soft' : 'border-hairline bg-paper-soft',
            )}
          >
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-full bg-lime text-on-lime">
                <UserRound className="size-4.5" />
              </span>
              <div>
                <p className="text-[15px] font-medium">{t('Guarda les teves cites')}</p>
                <p className="text-xs text-muted">
                  {t('Amb un compte veuràs i gestionaràs totes les teves reserves')}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              className={cn(
                'w-full',
                dark ? 'border-white/25 text-surface hover:bg-white/5' : 'bg-surface',
              )}
              onClick={signInWithGoogle}
            >
              <GoogleIcon />
              {t('Continua amb Google')}
            </Button>
          </motion.div>
        ) : null}

        {claimed ? (
          <Link
            to="/my"
            className={cn(
              'mt-5 flex h-12 items-center justify-center gap-2 rounded-full border font-display font-bold tracking-tight',
              dark
                ? 'border-white/25 text-surface hover:bg-white/5'
                : 'border-hairline text-ink hover:bg-paper-soft',
            )}
          >
            <CalendarDays className="size-4" />
            {t('Les meves cites')}
          </Link>
        ) : null}
      </section>
    </main>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4.5" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.85-.08-1.66-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.86c2.26-2.09 3.58-5.17 3.58-8.81Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.86-3c-1.07.72-2.45 1.15-4.08 1.15-3.13 0-5.78-2.12-6.73-4.96H1.29v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.28V6.63H1.29a12 12 0 0 0 0 10.74l3.98-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.77 0 3.35.61 4.6 1.8l3.42-3.42A11.97 11.97 0 0 0 12 0 12 12 0 0 0 1.29 6.63l3.98 3.09C6.22 6.88 8.87 4.77 12 4.77Z"
      />
    </svg>
  );
}
