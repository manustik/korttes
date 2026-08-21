import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import {
  BellRing,
  CalendarPlus,
  CircleUserRound,
  Gift,
  LogOut,
  MoveRight,
  Star,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { EnablePush } from '@/components/ui/enable-push';
import { LangToggle } from '@/components/ui/lang-toggle';
import { PageLoader } from '@/components/ui/spinner';
import { ApiError, meApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import { supabase } from '@/lib/supabase';
import { formatPrice, formatTime } from '@/lib/utils';

interface CustomerBooking {
  id: string;
  startsAt: string;
  endsAt: string;
  status: 'confirmed' | 'cancelled' | 'no_show';
  cancellationReason: string | null;
  cancelledBy: 'customer' | 'salon' | 'system' | null;
  cancelledAt: string | null;
  modificationDeadline: string | null;
  minCancellationHours: number | null;
  canCancel: boolean;
  canReschedule: boolean;
  reviewed?: boolean;
  salon: {
    name: string;
    slug: string;
    address: string | null;
    phone: string | null;
    timezone: string;
    googleReviewUrl?: string | null;
  } | null;
  service: { name: string; durationMinutes: number; priceCents: number } | null;
  stylist: { id: string; name: string } | null;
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

interface WaitlistItem {
  id: string;
  date: string;
  status: 'active' | 'notified';
  notifiedAt: string | null;
  salon: { name: string; slug: string; timezone: string } | null;
  service: { id: string; name: string } | null;
  stylist: { id: string; name: string } | null;
}

export const Route = createFileRoute('/mis-reservas')({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: '/login', search: { next: '/mis-reservas' } });
  },
  component: MisReservasPage,
});

function formatDay(iso: string, timezone?: string): string {
  const value = new Intl.DateTimeFormat(currentLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(timezone ? { timeZone: timezone } : {}),
  }).format(new Date(iso));
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function icsEscape(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function icsDate(iso: string): string {
  return new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

async function addToCalendar(booking: CustomerBooking): Promise<void> {
  const salon = booking.salon?.name ?? 'korttes';
  const service = booking.service?.name ?? 'Cita';
  const content = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//korttes//Reservas//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${booking.id}@korttes.com`,
    `DTSTAMP:${icsDate(new Date().toISOString())}`,
    `DTSTART:${icsDate(booking.startsAt)}`,
    `DTEND:${icsDate(booking.endsAt)}`,
    `SUMMARY:${icsEscape(`${service} en ${salon}`)}`,
    booking.salon?.address ? `LOCATION:${icsEscape(booking.salon.address)}` : null,
    booking.stylist
      ? `DESCRIPTION:${icsEscape(`Con ${booking.stylist.name} · Reserva gestionada con korttes`)}`
      : null,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');
  const file = new File([content], 'cita-korttes.ics', { type: 'text/calendar;charset=utf-8' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: `${service} · ${salon}` });
      return;
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function MisReservasPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [cancelTarget, setCancelTarget] = useState<CustomerBooking | null>(null);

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
  const waitlistQuery = useQuery({
    queryKey: ['my-waitlist'],
    queryFn: () => meApi<{ waitlist: WaitlistItem[] }>('/waitlist'),
  });

  const cancel = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      meApi(`/bookings/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-bookings'] });
      setCancelTarget(null);
      toast.success(tx('Cita cancelada'));
    },
    onError: (error) => {
      if (error instanceof ApiError && error.message === 'modification_window_closed') {
        toast.error(tx('Ya ha pasado el límite para cancelar online'));
      } else {
        toast.error(tx('No se ha podido guardar'));
      }
    },
  });
  const leaveWaitlist = useMutation({
    mutationFn: (id: string) => meApi(`/waitlist/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-waitlist'] });
      toast.success(tx('Alerta eliminada'));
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

        {(waitlistQuery.data?.waitlist.length ?? 0) > 0 ? (
          <div className="mt-8">
            <h2 className="mb-3 font-display text-xs font-bold uppercase tracking-wide text-muted">
              {t('Lista de espera')}
            </h2>
            <div className="flex flex-col gap-3">
              {waitlistQuery.data?.waitlist.map((entry) => (
                <WaitlistCard
                  key={entry.id}
                  entry={entry}
                  pending={leaveWaitlist.isPending}
                  onLeave={() => leaveWaitlist.mutate(entry.id)}
                />
              ))}
            </div>
          </div>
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
                      onCancel={() => setCancelTarget(b)}
                      onCalendar={() => addToCalendar(b)}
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
      {cancelTarget ? (
        <CancelBookingSheet
          booking={cancelTarget}
          pending={cancel.isPending}
          onClose={() => setCancelTarget(null)}
          onConfirm={(reason) => cancel.mutate({ id: cancelTarget.id, reason })}
        />
      ) : null}
    </main>
  );
}

function WaitlistCard({
  entry,
  pending,
  onLeave,
}: {
  entry: WaitlistItem;
  pending: boolean;
  onLeave: () => void;
}) {
  const { t } = useI18n();
  const notified = entry.status === 'notified';
  const rawDate = new Intl.DateTimeFormat(currentLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(`${entry.date}T12:00:00`));
  const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
  return (
    <article
      className={`overflow-hidden rounded-card border ${
        notified ? 'border-lime bg-lime/10' : 'border-hairline bg-surface'
      }`}
    >
      <div className="flex items-start gap-3 p-4">
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-full ${
            notified ? 'bg-lime text-ink' : 'bg-paper text-muted'
          }`}
        >
          <BellRing className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-display text-lg font-bold leading-tight">
                {entry.salon?.name ?? '—'}
              </p>
              <p className="mt-0.5 text-sm text-muted">
                {entry.service?.name}
                {entry.stylist ? ` · ${entry.stylist.name}` : ''}
              </p>
            </div>
            <button
              type="button"
              disabled={pending}
              onClick={onLeave}
              className="shrink-0 text-xs font-semibold text-muted underline underline-offset-2"
            >
              {t('Salir')}
            </button>
          </div>
          <p className="mt-2 text-[15px] font-medium">{dateLabel}</p>
          <p className={`mt-1 text-sm ${notified ? 'font-semibold text-ink' : 'text-muted'}`}>
            {notified ? t('Hay un hueco disponible') : t('Te avisaremos si alguien cancela')}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {t('El hueco será para quien confirme primero.')}
          </p>
        </div>
      </div>
      {notified && entry.salon && entry.service ? (
        <Link
          to="/$slug"
          params={{ slug: entry.salon.slug }}
          search={{ service: entry.service.id, date: entry.date }}
          className="flex min-h-12 items-center justify-between border-t border-lime/40 bg-lime px-4 font-display text-sm font-bold text-ink"
        >
          {t('Ver huecos ahora')}
          <MoveRight className="size-4" />
        </Link>
      ) : null}
    </article>
  );
}

function BookingCard({
  booking,
  onCancel,
  onCalendar,
}: {
  booking: CustomerBooking;
  onCancel?: () => void;
  onCalendar?: () => void;
}) {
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

      <div className="mt-3 flex items-center justify-between gap-3">
        <p className={`text-[15px] ${inactive ? 'text-muted line-through' : 'text-ink'}`}>
          <span>{formatDay(booking.startsAt, tz)}</span>
          {' · '}
          {formatTime(booking.startsAt, tz)}
        </p>
        {cancelled ? (
          <span className="text-sm font-medium text-coral">{t('Cancelada')}</span>
        ) : noShow ? (
          <span className="text-sm font-medium text-coral">{t('Ausencia')}</span>
        ) : null}
      </div>

      {onCancel || onCalendar ? (
        <div className="mt-4 grid grid-cols-2 overflow-hidden rounded-xl border border-hairline bg-paper">
          {booking.canReschedule ? (
            <Link
              to="/mis-reservas/$id/mover"
              params={{ id: booking.id }}
              className="col-span-2 flex min-h-12 items-center justify-between border-b border-hairline bg-lime/20 px-3 text-sm font-bold text-ink"
            >
              <span className="flex items-center gap-2">
                <MoveRight className="size-4" />
                {t('Mover cita')}
              </span>
              <span className="font-normal text-muted">{t('Elige otro hueco')}</span>
            </Link>
          ) : null}
          {onCalendar ? (
            <button
              type="button"
              onClick={onCalendar}
              className="flex min-h-11 items-center justify-center gap-1.5 border-r border-hairline px-2 text-xs font-semibold text-ink"
            >
              <CalendarPlus className="size-4" />
              {t('Calendario')}
            </button>
          ) : null}
          {onCancel && booking.canCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="flex min-h-11 items-center justify-center px-2 text-xs font-semibold text-coral"
            >
              {t('Cancelar')}
            </button>
          ) : booking.salon?.phone ? (
            <a
              href={`tel:${booking.salon.phone}`}
              className="flex min-h-11 items-center justify-center px-2 text-xs font-semibold text-ink"
            >
              {t('Contactar')}
            </a>
          ) : null}
        </div>
      ) : null}
      {onCancel && !booking.canCancel ? (
        <p className="mt-2 text-xs leading-relaxed text-muted">
          {t('El plazo de cambios online ha terminado. Contacta con el negocio.')}
        </p>
      ) : null}
      {booking.cancellationReason ? (
        <p className="mt-2 text-xs text-muted">
          {t('Motivo')}: {booking.cancellationReason}
        </p>
      ) : null}
    </div>
  );
}

const CANCELLATION_REASONS = [
  'Me ha surgido un imprevisto',
  'Quiero cambiar la fecha',
  'Ya no necesito el servicio',
  'Otro motivo',
] as const;

function CancelBookingSheet({
  booking,
  pending,
  onClose,
  onConfirm,
}: {
  booking: CustomerBooking;
  pending: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const { t } = useI18n();
  const [reason, setReason] = useState<string>('');
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-ink/55 px-3 pt-16 backdrop-blur-sm">
      <button
        type="button"
        aria-label={t('Cerrar')}
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-title"
        className="safe-bottom relative mx-auto w-full max-w-md rounded-t-[28px] bg-paper px-5 pt-5 pb-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-coral">
              {t('Cancelar cita')}
            </p>
            <h2 id="cancel-title" className="mt-1 font-display text-2xl font-bold leading-tight">
              {booking.salon?.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Cerrar')}
            className="flex size-10 shrink-0 items-center justify-center rounded-full border border-hairline bg-surface"
          >
            <X className="size-4" />
          </button>
        </div>
        <p className="mt-2 text-sm text-muted">
          <span>{formatDay(booking.startsAt, booking.salon?.timezone)}</span>
          {' · '}
          {formatTime(booking.startsAt, booking.salon?.timezone)}
        </p>
        <p className="mt-5 text-[15px] font-semibold">{t('¿Por qué cancelas?')}</p>
        <div className="mt-2 flex flex-col gap-2">
          {CANCELLATION_REASONS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setReason(item)}
              className={`min-h-11 rounded-xl border px-3 text-left text-[15px] transition-colors ${
                reason === item ? 'border-ink bg-ink text-paper' : 'border-hairline bg-surface'
              }`}
            >
              {t(item)}
            </button>
          ))}
        </div>
        <Button
          size="lg"
          variant="danger"
          disabled={!reason || pending}
          onClick={() => onConfirm(reason)}
          className="mt-5 w-full"
        >
          {pending ? t('Cancelando…') : t('Confirmar cancelación')}
        </Button>
      </section>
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
