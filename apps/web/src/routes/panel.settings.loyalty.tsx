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

export const Route = createFileRoute('/panel/settings/loyalty')({
  component: LoyaltyPage,
});

interface Loyalty {
  enabled: boolean;
  threshold: number | null;
  reward: string | null;
}

function LoyaltyPage() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['loyalty'], queryFn: () => adminApi<Loyalty>('/loyalty') });

  const [enabled, setEnabled] = useState(false);
  const [threshold, setThreshold] = useState('5');
  const [reward, setReward] = useState('');

  useEffect(() => {
    const d = query.data;
    if (d) {
      setEnabled(d.enabled);
      setThreshold(d.threshold ? String(d.threshold) : '5');
      setReward(d.reward ?? '');
    }
  }, [query.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      adminApi('/loyalty', {
        method: 'PUT',
        body: JSON.stringify({
          enabled,
          threshold: enabled ? Number(threshold) : null,
          reward: enabled ? reward.trim() || null : null,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['loyalty'] });
      toast.success(tx('Cambios guardados'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  if (query.isLoading) {
    return (
      <main className="safe-top px-5">
        <SettingsHeader title={t('Fidelización')} />
        <PageLoader />
      </main>
    );
  }

  const valid = !enabled || (Number(threshold) >= 2 && reward.trim().length >= 2);
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (valid) saveMutation.mutate();
  }

  return (
    <main className="safe-top px-5">
      <SettingsHeader title={t('Fidelización')} />
      <p className="mb-4 text-sm text-muted">
        {t('Premia a tus clientes recurrentes con la recompensa que tú decidas.')}
      </p>

      <form onSubmit={onSubmit} className="flex flex-col gap-4 pb-8">
        <div className="flex items-center justify-between gap-3 rounded-card border border-hairline bg-surface px-4 py-3">
          <span className="text-[15px] font-medium">{t('Activar tarjeta de fidelidad')}</span>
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
          <>
            <Field label={t('Visitas para la recompensa')}>
              <Input
                type="number"
                min={2}
                max={50}
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
              />
            </Field>
            <Field
              label={t('Recompensa')}
              placeholder={t('Ej. Un corte gratis')}
              value={reward}
              onChange={(e) => setReward(e.target.value)}
            />
            <p className="rounded-card bg-lime/10 px-4 py-3 text-sm text-ink">
              {t('Tras {n} visitas, el cliente consigue: {reward}')
                .replace('{n}', threshold || '…')
                .replace('{reward}', reward.trim() || '…')}
            </p>
          </>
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
