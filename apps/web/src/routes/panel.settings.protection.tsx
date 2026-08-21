import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from '@/components/panel/settings-header';
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';

interface Protection {
  maxNoShows: number | null;
  maxActiveBookings: number | null;
  allowSameDay: boolean;
  minCancellationHours: number;
  allowCustomerReschedule: boolean;
  sanctionMessage: string | null;
}
interface Block {
  customerId: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  createdAt: string;
}

export const Route = createFileRoute('/panel/settings/protection')({
  component: ProtectionPage,
});

const inputCls =
  'h-12 w-full rounded-xl border border-hairline bg-surface px-3 text-[15px] outline-none focus:border-ink';

function ProtectionPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['protection'],
    queryFn: () => adminApi<Protection>('/protection'),
  });
  const blocksQuery = useQuery({
    queryKey: ['blocks'],
    queryFn: () => adminApi<{ blocks: Block[] }>('/blocks'),
  });

  const [maxNoShows, setMaxNoShows] = useState('');
  const [maxActive, setMaxActive] = useState('');
  const [allowSameDay, setAllowSameDay] = useState(true);
  const [minCancellationHours, setMinCancellationHours] = useState('2');
  const [allowCustomerReschedule, setAllowCustomerReschedule] = useState(true);
  const [sanctionMessage, setSanctionMessage] = useState('');

  useEffect(() => {
    const p = query.data;
    if (p) {
      setMaxNoShows(p.maxNoShows?.toString() ?? '');
      setMaxActive(p.maxActiveBookings?.toString() ?? '');
      setAllowSameDay(p.allowSameDay);
      setMinCancellationHours(String(p.minCancellationHours));
      setAllowCustomerReschedule(p.allowCustomerReschedule);
      setSanctionMessage(p.sanctionMessage ?? '');
    }
  }, [query.data]);

  const save = useMutation({
    mutationFn: () =>
      adminApi('/protection', {
        method: 'PATCH',
        body: JSON.stringify({
          maxNoShows: maxNoShows ? Number(maxNoShows) : null,
          maxActiveBookings: maxActive ? Number(maxActive) : null,
          allowSameDay,
          minCancellationHours: Number(minCancellationHours || 0),
          allowCustomerReschedule,
          sanctionMessage: sanctionMessage.trim() || null,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['protection'] });
      toast.success(tx('Cambios guardados'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  const unblock = useMutation({
    mutationFn: (customerId: string) => adminApi(`/blocks/${customerId}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['blocks'] }),
  });

  if (query.isLoading) return <PageLoader />;
  const blocks = blocksQuery.data?.blocks ?? [];

  return (
    <main className="safe-top px-5 pb-10">
      <SettingsHeader title={t('Protección')} />

      <div className="flex flex-col gap-5">
        <div>
          <p className="text-[15px] font-medium">{t('Máximo de ausencias')}</p>
          <p className="mb-2 text-sm text-muted">
            {t('Después de estas ausencias, el cliente no podrá reservar online.')}
          </p>
          <input
            value={maxNoShows}
            onChange={(e) => setMaxNoShows(e.target.value.replace(/\D/g, ''))}
            inputMode="numeric"
            placeholder={t('Sin límite')}
            className={inputCls}
          />
        </div>

        <div>
          <p className="text-[15px] font-medium">{t('Máximo de citas activas')}</p>
          <p className="mb-2 text-sm text-muted">
            {t('Citas próximas que un cliente puede tener a la vez.')}
          </p>
          <input
            value={maxActive}
            onChange={(e) => setMaxActive(e.target.value.replace(/\D/g, ''))}
            inputMode="numeric"
            placeholder={t('Sin límite')}
            className={inputCls}
          />
        </div>

        <div className="flex items-center justify-between rounded-card border border-hairline bg-surface p-4">
          <span className="text-[15px] font-medium">{t('Permitir reservas el mismo día')}</span>
          <Toggle on={allowSameDay} onClick={() => setAllowSameDay((v) => !v)} />
        </div>

        <div className="rounded-card border border-hairline bg-surface p-4">
          <p className="text-[15px] font-medium">{t('Antelación mínima para cancelar')}</p>
          <p className="mb-3 text-sm text-muted">
            {t('Pasado este límite, el cliente deberá contactar directamente con el negocio.')}
          </p>
          <div className="flex items-center gap-3">
            <input
              value={minCancellationHours}
              onChange={(e) => setMinCancellationHours(e.target.value.replace(/\D/g, ''))}
              inputMode="numeric"
              aria-label={t('Horas de antelación')}
              className={`${inputCls} max-w-24`}
            />
            <span className="text-[15px] text-muted">{t('horas antes')}</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-card border border-hairline bg-surface p-4">
          <div>
            <p className="text-[15px] font-medium">{t('Permitir que el cliente mueva su cita')}</p>
            <p className="mt-0.5 text-sm text-muted">
              {t('Solo podrá elegir un hueco disponible antes del límite de cancelación.')}
            </p>
          </div>
          <Toggle
            on={allowCustomerReschedule}
            onClick={() => setAllowCustomerReschedule((value) => !value)}
          />
        </div>

        <div>
          <p className="text-[15px] font-medium">{t('Mensaje para clientes sancionados')}</p>
          <textarea
            value={sanctionMessage}
            onChange={(e) => setSanctionMessage(e.target.value)}
            rows={3}
            maxLength={280}
            placeholder={t('Opcional')}
            className="mt-2 w-full rounded-xl border border-hairline bg-surface p-3 text-[15px] outline-none focus:border-ink"
          />
        </div>

        <Button size="lg" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? t('Guardando…') : t('Guardar')}
        </Button>
      </div>

      <h2 className="mt-8 mb-3 font-display text-lg font-bold">{t('Clientes bloqueados')}</h2>
      {blocks.length === 0 ? (
        <p className="text-[15px] text-muted">{t('Ningún cliente bloqueado')}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {blocks.map((b) => (
            <div
              key={b.customerId}
              className="flex items-center justify-between gap-3 rounded-card border border-hairline bg-surface p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-[15px] font-medium">
                  {b.name || b.phone || b.email || '—'}
                </p>
                {b.phone ? <p className="text-sm text-muted">{b.phone}</p> : null}
              </div>
              <button
                type="button"
                onClick={() => unblock.mutate(b.customerId)}
                className="shrink-0 rounded-chip border border-hairline px-3 py-1.5 text-sm font-medium text-ink hover:bg-paper-soft"
              >
                {t('Desbloquear')}
              </button>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}

function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-lime' : 'bg-hairline'}`}
    >
      <span
        className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : 'translate-x-0.5'}`}
      />
    </button>
  );
}
