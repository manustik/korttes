import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from '@/components/panel/settings-header';
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import { todayDateString } from '@/lib/utils';

interface Closure {
  id: string;
  date: string;
}

export const Route = createFileRoute('/panel/settings/festivos')({
  component: FestivosPage,
});

function FestivosPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [date, setDate] = useState('');

  const query = useQuery({
    queryKey: ['closures'],
    queryFn: () => adminApi<{ closures: Closure[] }>('/closures'),
  });

  const add = useMutation({
    mutationFn: (d: string) =>
      adminApi('/closures', { method: 'POST', body: JSON.stringify({ date: d }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['closures'] });
      setDate('');
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  const remove = useMutation({
    mutationFn: (id: string) => adminApi(`/closures/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['closures'] }),
  });

  const closures = query.data?.closures ?? [];

  return (
    <main className="safe-top px-5 pb-8">
      <SettingsHeader title={t('Festivos')} />

      <div className="mb-5 flex gap-2">
        <input
          type="date"
          min={todayDateString()}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="h-12 min-w-0 flex-1 rounded-xl border border-hairline bg-surface px-3 text-[15px] outline-none focus:border-ink"
        />
        <Button
          disabled={!date || add.isPending}
          onClick={() => date && add.mutate(date)}
          className="shrink-0"
        >
          {t('Añadir')}
        </Button>
      </div>

      {query.isLoading ? (
        <PageLoader />
      ) : closures.length === 0 ? (
        <p className="rounded-card border border-dashed border-hairline py-10 text-center text-[15px] text-muted">
          {t('Sin días festivos')}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-surface">
          {closures.map((cl) => (
            <li key={cl.id} className="flex items-center justify-between px-4 py-3">
              <span className="text-[15px] font-medium capitalize">
                {new Intl.DateTimeFormat(currentLocale(), {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                }).format(new Date(`${cl.date}T12:00:00`))}
              </span>
              <button
                type="button"
                aria-label={t('Eliminar')}
                onClick={() => remove.mutate(cl.id)}
                className="flex size-10 items-center justify-center rounded-full text-muted hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
