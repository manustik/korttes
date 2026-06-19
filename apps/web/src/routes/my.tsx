import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { CalendarDays, LogOut } from 'lucide-react';
import { LangToggle } from '@/components/ui/lang-toggle';
import { PageLoader } from '@/components/ui/spinner';
import { customerApi } from '@/lib/api';
import { currentLocale, useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { cn, formatPrice, formatTime } from '@/lib/utils';

interface CustomerBooking {
  id: string;
  startsAt: string;
  endsAt: string;
  status: 'confirmed' | 'cancelled';
  cancelToken: string;
  salonName: string;
  salonSlug: string;
  serviceName: string;
  stylistName: string;
  priceCents: number;
}

export const Route = createFileRoute('/my')({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: '/login', search: { next: '/my' } });
  },
  component: MyBookingsPage,
});

function MyBookingsPage() {
  const { t } = useI18n();
  const navigate = useNavigate();

  const bookingsQuery = useQuery({
    queryKey: ['customer-bookings'],
    queryFn: () => customerApi<{ bookings: CustomerBooking[] }>('/bookings'),
  });

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: '/' });
  }

  const all = bookingsQuery.data?.bookings ?? [];
  const now = Date.now();
  const upcoming = all
    .filter((b) => b.status === 'confirmed' && new Date(b.startsAt).getTime() > now)
    .reverse();
  const past = all.filter((b) => b.status !== 'confirmed' || new Date(b.startsAt).getTime() <= now);

  return (
    <main className="safe-top safe-bottom mx-auto min-h-svh max-w-md px-5 pb-10">
      <header className="flex items-center justify-between py-5">
        <Link to="/" className="font-display text-2xl font-bold tracking-tight">
          korttes
        </Link>
        <div className="flex items-center gap-2">
          <LangToggle />
          <button
            type="button"
            onClick={signOut}
            aria-label={t('Tanca la sessió')}
            className="flex size-9 items-center justify-center rounded-full border border-hairline text-muted hover:bg-paper-soft"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </header>

      <h1 className="mb-5 font-display text-3xl font-bold tracking-tight">
        {t('Les meves cites')}
      </h1>

      {bookingsQuery.isLoading ? (
        <PageLoader />
      ) : all.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-hairline py-14 text-center">
          <CalendarDays className="size-8 text-muted" />
          <p className="text-[15px] text-muted">{t('Encara no tens cap cita')}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {upcoming.length > 0 ? (
            <section className="flex flex-col gap-2.5">
              <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">
                {t('Properes')}
              </h2>
              {upcoming.map((b) => (
                <BookingCard key={b.id} booking={b} />
              ))}
            </section>
          ) : null}
          {past.length > 0 ? (
            <section className="flex flex-col gap-2.5">
              <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">
                {t('Anteriors')}
              </h2>
              {past.map((b) => (
                <BookingCard key={b.id} booking={b} muted />
              ))}
            </section>
          ) : null}
        </div>
      )}
    </main>
  );
}

function BookingCard({ booking, muted }: { booking: CustomerBooking; muted?: boolean }) {
  const { t } = useI18n();
  const date = new Intl.DateTimeFormat(currentLocale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(booking.startsAt));
  return (
    <Link
      to="/b/$token"
      params={{ token: booking.cancelToken }}
      className={cn(
        'flex items-center justify-between gap-3 rounded-card border border-hairline bg-surface p-4 shadow-card transition-colors hover:border-ink/40',
        muted && 'opacity-55',
      )}
    >
      <div>
        <p className="text-[15px] font-medium">{booking.salonName}</p>
        <p className="text-sm text-muted">
          {booking.serviceName} · {booking.stylistName}
        </p>
        {booking.status === 'cancelled' ? (
          <span className="mt-1 inline-block rounded-full bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">
            {t('Cancel·lada')}
          </span>
        ) : null}
      </div>
      <div className="text-right">
        <p className="font-display text-lg capitalize">{date}</p>
        <p className="text-sm text-muted tabular-nums">{formatTime(booking.startsAt)}</p>
        <p className="text-xs text-muted">{formatPrice(booking.priceCents)}</p>
      </div>
    </Link>
  );
}
