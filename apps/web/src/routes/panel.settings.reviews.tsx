import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Star } from 'lucide-react';
import { SettingsHeader } from '@/components/panel/settings-header';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale } from '@/lib/i18n-core';

export const Route = createFileRoute('/panel/settings/reviews')({
  component: ReviewsPage,
});

interface ReviewsData {
  googleReviewUrl: string | null;
  average: number;
  count: number;
  reviews: {
    id: string;
    rating: number;
    comment: string | null;
    createdAt: string;
    customerName: string | null;
  }[];
}

function Stars({ value, size }: { value: number; size: string }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${size} ${n <= Math.round(value) ? 'fill-lime text-lime' : 'text-hairline'}`}
        />
      ))}
    </div>
  );
}

function ReviewsPage() {
  const { t } = useI18n();
  const query = useQuery({
    queryKey: ['reviews'],
    queryFn: () => adminApi<ReviewsData>('/reviews'),
  });

  if (query.isLoading || !query.data) {
    return (
      <main className="safe-top px-5">
        <SettingsHeader title={t('Reseñas')} />
        <PageLoader />
      </main>
    );
  }
  const d = query.data;

  return (
    <main className="safe-top px-5 pb-8">
      <SettingsHeader title={t('Reseñas')} />

      <div className="flex flex-col items-center rounded-card border border-hairline bg-surface p-5 text-center">
        <p className="font-display text-4xl font-bold tabular-nums">
          {d.count ? d.average.toFixed(1) : '—'}
        </p>
        <div className="mt-1">
          <Stars value={d.average} size="size-4" />
        </div>
        <p className="mt-1 text-sm text-muted">
          {d.count} {t(d.count === 1 ? 'reseña' : 'reseñas')}
        </p>
      </div>

      {!d.googleReviewUrl ? (
        <p className="mt-3 rounded-card border border-dashed border-hairline p-4 text-sm text-muted">
          {t(
            'Añade tu enlace de Google en Perfil para enviar a los clientes contentos a dejar reseña.',
          )}
        </p>
      ) : null}

      <div className="mt-5 flex flex-col gap-3">
        {d.reviews.length === 0 ? (
          <p className="text-[15px] text-muted">{t('Sin reseñas todavía')}</p>
        ) : (
          d.reviews.map((r) => (
            <div key={r.id} className="rounded-card border border-hairline bg-surface p-3">
              <div className="flex items-center justify-between">
                <Stars value={r.rating} size="size-3.5" />
                <span className="text-xs text-muted">
                  {new Intl.DateTimeFormat(currentLocale(), {
                    day: 'numeric',
                    month: 'short',
                  }).format(new Date(r.createdAt))}
                </span>
              </div>
              <p className="mt-1 text-sm font-medium">{r.customerName || '—'}</p>
              {r.comment ? <p className="mt-0.5 text-sm text-muted">{r.comment}</p> : null}
            </div>
          ))
        )}
      </div>
    </main>
  );
}
