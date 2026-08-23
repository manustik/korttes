import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { type FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from '@/components/panel/settings-header';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/panel/settings/rebook')({
  component: RebookPage,
});

function RebookPage() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['rebook'],
    queryFn: () => adminApi<{ intervalWeeks: number | null }>('/rebook'),
  });

  const [enabled, setEnabled] = useState(false);
  const [weeks, setWeeks] = useState('4');

  useEffect(() => {
    const w = query.data?.intervalWeeks;
    if (w != null) {
      setEnabled(true);
      setWeeks(String(w));
    } else if (query.data) {
      setEnabled(false);
    }
  }, [query.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      adminApi('/rebook', {
        method: 'PUT',
        body: JSON.stringify({ intervalWeeks: enabled ? Number(weeks) : null }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rebook'] });
      toast.success(tx('Cambios guardados'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  if (query.isLoading) {
    return (
      <main className="safe-top px-5">
        <SettingsHeader title={t('Recordar a clientes')} />
        <PageLoader />
      </main>
    );
  }

  const valid = !enabled || Number(weeks) >= 1;
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (valid) saveMutation.mutate();
  }

  return (
    <main className="safe-top px-5">
      <SettingsHeader title={t('Recordar a clientes')} />
      <p className="mb-4 text-sm text-muted">
        {t('Detecta a los clientes que llevan tiempo sin volver para que no se te escapen.')}
      </p>

      <form onSubmit={onSubmit} className="flex flex-col gap-4 pb-8">
        <div className="flex items-center justify-between gap-3 rounded-card border border-hairline bg-surface px-4 py-3">
          <span className="text-[15px] font-medium">{t('Activar recordatorios')}</span>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() => setEnabled(!enabled)}
            className={cn(
              'relative h-7 w-12 shrink-0 rounded-full transition-colors',
              enabled ? 'bg-lime' : 'bg-line',
            )}
          >
            <span
              className={cn(
                'absolute top-1 size-5 rounded-full shadow transition-all',
                enabled ? 'left-6 bg-ink' : 'left-1 bg-white',
              )}
            />
          </button>
        </div>

        {enabled ? (
          <Field label={t('Semanas desde la última visita')}>
            <Input
              type="number"
              min={1}
              max={52}
              value={weeks}
              onChange={(e) => setWeeks(e.target.value)}
            />
          </Field>
        ) : null}

        <Button
          type="submit"
          size="lg"
          disabled={!valid || saveMutation.isPending}
          className="mt-2"
        >
          {saveMutation.isPending ? t('Guardando…') : t('Guardar')}
        </Button>
      </form>
    </main>
  );
}
