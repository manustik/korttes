import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight, Phone } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import type { AgendaBooking, Stylist } from '@/lib/types';
import { addDays, cn, formatTime, todayDateString } from '@/lib/utils';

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
  const [stylistFilter, setStylistFilter] = useState<string | null>(null);
  const queryClient = useQueryClient();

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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['bookings', date] }),
    onError: () => toast.error(tx('Hi ha hagut un error')),
  });

  const noShowMutation = useMutation({
    mutationFn: ({ id, value }: { id: string; value: boolean }) =>
      adminApi(`/bookings/${id}/no-show`, { method: 'POST', body: JSON.stringify({ value }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['bookings', date] }),
    onError: () => toast.error(tx('Hi ha hagut un error')),
  });

  function setDate(next: string) {
    navigate({ search: { date: next } });
  }

  const dayLabel = new Intl.DateTimeFormat(currentLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(`${date}T12:00:00`));

  const stylists = stylistsQuery.data?.stylists ?? [];
  const bookings = (bookingsQuery.data?.bookings ?? []).filter(
    (b) => !stylistFilter || b.stylistId === stylistFilter,
  );

  return (
    <main className="safe-top px-5">
      <header className="flex items-center justify-between py-4">
        <h1 className="font-display text-3xl font-bold tracking-tight">{t('Agenda')}</h1>
        <button
          type="button"
          onClick={() => setDate(todayDateString())}
          className="rounded-full border border-hairline px-3 py-1.5 text-xs font-semibold text-muted hover:bg-paper-soft"
        >
          {t('Avui')}
        </button>
      </header>

      <div className="flex items-center justify-between rounded-card border border-hairline bg-surface px-2 py-2">
        <button
          type="button"
          aria-label="previous day"
          onClick={() => setDate(addDays(date, -1))}
          className="flex size-10 items-center justify-center rounded-full hover:bg-paper-soft"
        >
          <ChevronLeft className="size-5" />
        </button>
        <span className="text-[15px] font-medium capitalize">{dayLabel}</span>
        <button
          type="button"
          aria-label="next day"
          onClick={() => setDate(addDays(date, 1))}
          className="flex size-10 items-center justify-center rounded-full hover:bg-paper-soft"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>

      {stylists.length > 1 ? (
        <div className="no-scrollbar -mx-5 mt-4 flex gap-2 overflow-x-auto px-5">
          <Chip active={stylistFilter === null} onClick={() => setStylistFilter(null)}>
            {t('Tots')}
          </Chip>
          {stylists
            .filter((s) => s.isActive)
            .map((s) => (
              <Chip
                key={s.id}
                active={stylistFilter === s.id}
                onClick={() => setStylistFilter(s.id)}
              >
                {s.name}
              </Chip>
            ))}
        </div>
      ) : null}

      <section className="mt-5 flex flex-col gap-3">
        {bookingsQuery.isLoading ? (
          <PageLoader />
        ) : bookings.length === 0 ? (
          <div className="rounded-card border border-dashed border-hairline py-14 text-center text-[15px] text-muted">
            {t('Sense cites aquest dia')}
          </div>
        ) : (
          bookings.map((b) => (
            <article
              key={b.id}
              className={cn(
                'rounded-card border border-hairline bg-surface p-4 shadow-card',
                (b.status === 'cancelled' || b.status === 'no_show') && 'opacity-50',
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-display text-xl tabular-nums">
                    {formatTime(b.startsAt)} – {formatTime(b.endsAt)}
                  </p>
                  <p className="mt-1 text-[15px] font-medium">{b.customerName}</p>
                  <p className="text-sm text-muted">
                    {b.serviceName} · {b.stylistName}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  {b.status === 'cancelled' ? (
                    <span className="rounded-full bg-danger-soft px-2.5 py-1 text-xs font-semibold text-danger">
                      {t('Cancel·lada')}
                    </span>
                  ) : b.status === 'no_show' ? (
                    <span className="rounded-full bg-danger-soft px-2.5 py-1 text-xs font-semibold text-danger">
                      {t('Absència')}
                    </span>
                  ) : (
                    <a
                      href={`tel:${b.customerPhone}`}
                      className="flex size-10 items-center justify-center rounded-full bg-lime text-on-lime"
                      aria-label={b.customerPhone}
                    >
                      <Phone className="size-4" />
                    </a>
                  )}
                </div>
              </div>

              {/* Future confirmed → cancel. Past confirmed → mark no-show. no_show → undo. */}
              {b.status === 'confirmed' && new Date(b.startsAt).getTime() > Date.now() ? (
                <button
                  type="button"
                  disabled={cancelMutation.isPending}
                  onClick={() => {
                    if (window.confirm(tx('Segur que vols cancel·lar la cita?'))) {
                      cancelMutation.mutate(b.id);
                    }
                  }}
                  className="mt-3 text-sm font-medium text-danger underline-offset-2 hover:underline"
                >
                  {t('Cancel·la la cita')}
                </button>
              ) : b.status === 'confirmed' && new Date(b.startsAt).getTime() <= Date.now() ? (
                <button
                  type="button"
                  disabled={noShowMutation.isPending}
                  onClick={() => noShowMutation.mutate({ id: b.id, value: true })}
                  className="mt-3 text-sm font-medium text-danger underline-offset-2 hover:underline"
                >
                  {t('No s’ha presentat')}
                </button>
              ) : b.status === 'no_show' ? (
                <button
                  type="button"
                  disabled={noShowMutation.isPending}
                  onClick={() => noShowMutation.mutate({ id: b.id, value: false })}
                  className="mt-3 text-sm font-medium text-muted underline-offset-2 hover:underline"
                >
                  {t('Desfés')}
                </button>
              ) : null}
            </article>
          ))
        )}
      </section>
    </main>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors',
        active
          ? 'border-ink bg-ink text-paper'
          : 'border-hairline bg-surface text-muted hover:bg-paper-soft',
      )}
    >
      {children}
    </button>
  );
}
