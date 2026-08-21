import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { CircleUserRound, Gift, LogOut, Star } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { EnablePush } from '@/components/ui/enable-push';
import { LangToggle } from '@/components/ui/lang-toggle';
import { PageLoader } from '@/components/ui/spinner';
import { meApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import { supabase } from '@/lib/supabase';
import { formatPrice, formatTime } from '@/lib/utils';

interface CustomerBooking {
  id: string;
  startsAt: string;
  endsAt: string;
  status: 'confirmed' | 'cancelled' | 'no_show';
  reviewed?: boolean;
  salon: {
    name: string;
    slug: string;
    address: string | null;
    timezone: string;
    googleReviewUrl?: string | null;
  } | null;
  service: { name: string; durationMinutes: number; priceCents: number } | null;
  stylist: { name: string } | null;
}

interface LoyaltyCard {
  salonName: string;
  salonSlug: string;
  threshold: number;
  reward: string | null;
  visits: number;
  redeemed: number;
  rewardsAvailable: number;
}

export const Route = createFileRoute('/mis-reservas')({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: '/login', search: { next: '/mis-reservas' } });
  },
  component: MisReservasPage,
});

function formatDay(iso: string, timezone?: string): string {
  return new Intl.DateTimeFormat(currentLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(timezone ? { timeZone: timezone } : {}),
  }).format(new Date(iso));
}

function MisReservasPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ['my-bookings'],
    queryFn: () => meApi<{ bookings: CustomerBooking[] }>('/bookings'),
  });
  const loyaltyQuery = useQuery({
    queryKey: ['my-loyalty'],
    queryFn: () => meApi<{ loyalty: LoyaltyCard[] }>('/loyalty'),
  });
  const rebookQuery = useQuery({
    queryKey: ['my-rebook'],
    queryFn: () =>
      meApi<{ rebook: { salonName: string; salonSlug: string; weeksAgo: number }[] }>('/rebook'),
  });

  const cancel = useMutation({
    mutationFn: (id: string) => meApi(`/bookings/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-bookings'] });
      toast.success(tx('Cita cancelada'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: '/' });
  }

  if (query.isLoading) return <PageLoader />;

  const all = query.data?.bookings ?? [];
  const now = Date.now();
  const upcoming = all
    .filter((b) => b.status === 'confirmed' && new Date(b.startsAt).getTime() >= now)
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  const past = all
    .filter((b) => !(b.status === 'confirmed' && new Date(b.startsAt).getTime() >= now))
    .sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());
  // Most recent completed, unreviewed visit → ask for a rating.
  const toReview = past.find(
    (b) =>
      b.status === 'confirmed' &&
      new Date(b.startsAt).getTime() < now &&
      !b.reviewed &&
      Boolean(b.salon),
  );

  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-svh w-full flex-col px-6 md:max-w-md">
      <header className="flex items-center justify-between py-5">
        <Link to="/" className="font-display text-2xl font-bold tracking-tight">
          korttes
        </Link>
        <div className="flex items-center gap-2">
          <LangToggle />
          <Link
            to="/cuenta"
            aria-label={t('Cuenta y privacidad')}
            className="flex size-9 items-center justify-center rounded-full border border-hairline text-muted hover:bg-paper-soft"
          >
            <CircleUserRound className="size-4" />
          </Link>
          <button
            type="button"
            onClick={signOut}
            aria-label={t('Cerrar sesión')}
            className="flex size-9 items-center justify-center rounded-full border border-hairline text-muted hover:bg-paper-soft"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </header>

      <section className="flex flex-1 flex-col pb-10">
        <h1 className="font-display text-4xl font-bold uppercase leading-[0.95] tracking-tight">
          {t('Mis reservas')}
        </h1>

        <EnablePush className="mt-6" description={t('Avísame si cambia alguna de mis citas')} />

        {(rebookQuery.data?.rebook ?? []).map((rb) => (
          <Link
            key={rb.salonSlug}
            to="/$slug"
            params={{ slug: rb.salonSlug }}
            className="mt-4 flex items-center justify-between gap-3 rounded-card bg-ink px-4 py-3 text-paper"
          >
            <span className="text-sm">
              {t('Hace {n} semanas de tu última cita en {salon}')
                .replace('{n}', String(rb.weeksAgo))
                .replace('{salon}', rb.salonName)}
            </span>
            <span className="shrink-0 text-sm font-bold">{t('Reservar')}</span>
          </Link>
        ))}

        {(loyaltyQuery.data?.loyalty ?? []).map((lo) => {
          const stamps = Math.min(lo.visits - lo.redeemed * lo.threshold, lo.threshold);
          const stampIds = Array.from(
            { length: lo.threshold },
            (_, position) => `${lo.salonSlug}-stamp-${position + 1}`,
          );
          return (
            <div
              key={lo.salonSlug}
              className="mt-4 rounded-card border border-lime/50 bg-lime/10 p-4"
            >
              <div className="flex items-baseline justify-between">
                <p className="text-[15px] font-medium">{lo.salonName}</p>
                <p className="text-sm tabular-nums text-muted">
                  {stamps}/{lo.threshold}
                </p>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {stampIds.map((stampId, i) => (
                  <span
                    key={stampId}
                    className={`size-5 rounded-full border ${
                      i < stamps ? 'border-lime bg-lime' : 'border-hairline'
                    }`}
                  />
                ))}
              </div>
              {lo.rewardsAvailable > 0 ? (
                <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <Gift className="size-4" />
                  {t('¡Recompensa lista!')}: {lo.reward}
                </p>
              ) : (
                <p className="mt-2 text-sm text-muted">
                  {t('Recompensa')}: {lo.reward || '—'}
                </p>
              )}
            </div>
          );
        })}

        {toReview ? (
          <ReviewPrompt
            booking={toReview}
            onReviewed={() => qc.invalidateQueries({ queryKey: ['my-bookings'] })}
          />
        ) : null}

        {all.length === 0 ? (
          <p className="mt-8 text-[15px] text-muted">{t('Aún no tienes ninguna cita')}</p>
        ) : (
          <div className="mt-8 flex flex-col gap-8">
            {upcoming.length > 0 ? (
              <div>
                <h2 className="mb-3 font-display text-xs font-bold uppercase tracking-wide text-muted">
                  {t('Próximas')}
                </h2>
                <div className="flex flex-col gap-3">
                  {upcoming.map((b) => (
                    <BookingCard
                      key={b.id}
                      booking={b}
                      onCancel={() => {
                        if (window.confirm(t('¿Seguro que quieres cancelar la cita?')))
                          cancel.mutate(b.id);
                      }}
                    />
                  ))}
                </div>
              </div>
            ) : null}

            {past.length > 0 ? (
              <div>
                <h2 className="mb-3 font-display text-xs font-bold uppercase tracking-wide text-muted">
                  {t('Anteriores')}
                </h2>
                <div className="flex flex-col gap-3">
                  {past.map((b) => (
                    <BookingCard key={b.id} booking={b} />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </main>
  );
}

function BookingCard({ booking, onCancel }: { booking: CustomerBooking; onCancel?: () => void }) {
  const { t } = useI18n();
  const tz = booking.salon?.timezone;
  const cancelled = booking.status === 'cancelled';
  const noShow = booking.status === 'no_show';
  const inactive = cancelled || noShow;
  return (
    <div className="rounded-card border border-hairline bg-surface p-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-lg font-bold leading-tight">
            {booking.salon?.name ?? '—'}
          </p>
          <p className="mt-0.5 text-sm text-muted">
            {booking.service?.name}
            {booking.stylist ? ` · ${t('con')} ${booking.stylist.name}` : ''}
          </p>
        </div>
        {booking.service ? (
          <span className="shrink-0 font-display font-bold">
            {formatPrice(booking.service.priceCents)}
          </span>
        ) : null}
      </div>

      <div className="mt-3 flex items-center justify-between">
        <p className={`text-[15px] ${inactive ? 'text-muted line-through' : 'text-ink'}`}>
          <span className="capitalize">{formatDay(booking.startsAt, tz)}</span>
          {' · '}
          {formatTime(booking.startsAt, tz)}
        </p>
        {cancelled ? (
          <span className="text-sm font-medium text-coral">{t('Cancelada')}</span>
        ) : noShow ? (
          <span className="text-sm font-medium text-coral">{t('Ausencia')}</span>
        ) : onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-chip border border-hairline px-2.5 py-1 text-xs font-medium text-coral hover:bg-coral-soft"
          >
            {t('Cancelar la reserva')}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Post-visit rating: ≥4★ funnels to Google, ≤3★ collects private feedback. */
function ReviewPrompt({
  booking,
  onReviewed,
}: {
  booking: CustomerBooking;
  onReviewed: () => void;
}) {
  const { t } = useI18n();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [done, setDone] = useState(false);
  const googleUrl = booking.salon?.googleReviewUrl;

  const submit = useMutation({
    mutationFn: (r: number) =>
      meApi('/reviews', {
        method: 'POST',
        body: JSON.stringify({
          bookingId: booking.id,
          rating: r,
          comment: r <= 3 ? comment.trim() || null : null,
        }),
      }),
    onSuccess: () => {
      setDone(true);
      onReviewed();
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  function pick(n: number) {
    setRating(n);
    if (n >= 4) submit.mutate(n);
  }

  if (done) {
    return (
      <div className="mt-6 rounded-card border border-lime/50 bg-lime/10 p-4">
        {rating >= 4 && googleUrl ? (
          <>
            <p className="text-[15px] font-medium">{t('¡Gracias por tu valoración!')}</p>
            <a
              href={googleUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-block font-bold text-ink underline underline-offset-2"
            >
              {t('Déjanos una reseña en Google')}
            </a>
          </>
        ) : (
          <p className="text-[15px] font-medium">{t('¡Gracias por tu opinión!')}</p>
        )}
      </div>
    );
  }

  return (
    <div className="mt-6 rounded-card border border-hairline bg-surface p-4">
      <p className="text-[15px] font-medium">
        {t('¿Qué tal tu visita en {salon}?').replace('{salon}', booking.salon?.name ?? '')}
      </p>
      <div className="mt-3 flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" onClick={() => pick(n)} aria-label={`${n}`}>
            <Star className={`size-8 ${n <= rating ? 'fill-lime text-lime' : 'text-hairline'}`} />
          </button>
        ))}
      </div>
      {rating > 0 && rating <= 3 ? (
        <div className="mt-3 flex flex-col gap-2">
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder={t('Cuéntanos qué podemos mejorar')}
            className="w-full rounded-xl border border-hairline bg-surface p-3 text-[15px] outline-none focus:border-ink"
          />
          <Button size="sm" disabled={submit.isPending} onClick={() => submit.mutate(rating)}>
            {t('Enviar')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
