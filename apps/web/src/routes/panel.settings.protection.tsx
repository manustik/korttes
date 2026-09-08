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
  newClientRequiresConfirmation: boolean;
  regularClientRequiresConfirmation: boolean;
  riskClientRequiresConfirmation: boolean;
  confirmationWindowHours: number;
  autoReleaseUnconfirmed: boolean;
}
interface Block {
  salonClientId: string;
  customerId: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  reason: string | null;
  createdAt: string | null;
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
    queryKey: ['client-blocks'],
    queryFn: () => adminApi<{ blocks: Block[] }>('/client-blocks'),
  });

  const [maxNoShows, setMaxNoShows] = useState('');
  const [maxActive, setMaxActive] = useState('');
  const [allowSameDay, setAllowSameDay] = useState(true);
  const [minCancellationHours, setMinCancellationHours] = useState('2');
  const [allowCustomerReschedule, setAllowCustomerReschedule] = useState(true);
  const [sanctionMessage, setSanctionMessage] = useState('');
  const [newClientRequiresConfirmation, setNewClientRequiresConfirmation] = useState(true);
  const [regularClientRequiresConfirmation, setRegularClientRequiresConfirmation] = useState(false);
  const [riskClientRequiresConfirmation, setRiskClientRequiresConfirmation] = useState(true);
  const [confirmationWindowHours, setConfirmationWindowHours] = useState('12');
  const [autoReleaseUnconfirmed, setAutoReleaseUnconfirmed] = useState(true);

  useEffect(() => {
    const p = query.data;
    if (p) {
      setMaxNoShows(p.maxNoShows?.toString() ?? '');
      setMaxActive(p.maxActiveBookings?.toString() ?? '');
      setAllowSameDay(p.allowSameDay);
      setMinCancellationHours(String(p.minCancellationHours));
      setAllowCustomerReschedule(p.allowCustomerReschedule);
      setSanctionMessage(p.sanctionMessage ?? '');
      setNewClientRequiresConfirmation(p.newClientRequiresConfirmation);
      setRegularClientRequiresConfirmation(p.regularClientRequiresConfirmation);
      setRiskClientRequiresConfirmation(p.riskClientRequiresConfirmation);
      setConfirmationWindowHours(String(p.confirmationWindowHours));
      setAutoReleaseUnconfirmed(p.autoReleaseUnconfirmed);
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
          newClientRequiresConfirmation,
          regularClientRequiresConfirmation,
          riskClientRequiresConfirmation,
          confirmationWindowHours: Number(confirmationWindowHours || 12),
          autoReleaseUnconfirmed,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['protection'] });
      toast.success(tx('Cambios guardados'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  const unblock = useMutation({
    mutationFn: (salonClientId: string) =>
      adminApi(`/client-blocks/${salonClientId}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['client-blocks'] }),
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

        <section className="rounded-card border border-hairline bg-surface p-4">
          <p className="font-display text-lg font-bold">{t('Confirmación inteligente')}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {t(
              'Pide una confirmación dentro de Korttes solo cuando el perfil del cliente lo necesite.',
            )}
          </p>
          <div className="mt-4 flex flex-col divide-y divide-hairline">
            <ProtectionToggle
              label={t('Clientes nuevos')}
              detail={t('Hasta que completen su primera cita')}
              on={newClientRequiresConfirmation}
              onClick={() => setNewClientRequiresConfirmation((value) => !value)}
            />
            <ProtectionToggle
              label={t('Clientes habituales')}
              detail={t('Con historial normal de asistencia')}
              on={regularClientRequiresConfirmation}
              onClick={() => setRegularClientRequiresConfirmation((value) => !value)}
            />
            <ProtectionToggle
              label={t('Clientes con riesgo')}
              detail={t('Ausencias o cancelaciones repetidas')}
              on={riskClientRequiresConfirmation}
              onClick={() => setRiskClientRequiresConfirmation((value) => !value)}
            />
          </div>
          <div className="mt-4">
            <p className="text-[15px] font-medium">{t('Plazo para confirmar')}</p>
            <p className="mb-2 text-sm text-muted">
              {t('La reserva aparecerá como pendiente durante este plazo.')}
            </p>
            <div className="flex items-center gap-3">
              <input
                value={confirmationWindowHours}
                onChange={(event) =>
                  setConfirmationWindowHours(event.target.value.replace(/\D/g, ''))
                }
                inputMode="numeric"
                aria-label={t('Horas para confirmar')}
                className={`${inputCls} max-w-24`}
              />
              <span className="text-[15px] text-muted">{t('horas')}</span>
            </div>
          </div>
          <div className="mt-4 border-t border-hairline pt-2">
            <ProtectionToggle
              label={t('Liberar el hueco automáticamente')}
              detail={t('Si el cliente no confirma dentro del plazo')}
              on={autoReleaseUnconfirmed}
              onClick={() => setAutoReleaseUnconfirmed((value) => !value)}
            />
          </div>
        </section>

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
              key={b.salonClientId}
              className="flex items-center justify-between gap-3 rounded-card border border-hairline bg-surface p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-[15px] font-medium">
                  {b.name || b.phone || b.email || '—'}
                </p>
                {b.phone ? <p className="text-sm text-muted">{b.phone}</p> : null}
                {b.reason ? <p className="text-xs text-muted">{b.reason}</p> : null}
              </div>
              <button
                type="button"
                onClick={() => unblock.mutate(b.salonClientId)}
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

function ProtectionToggle({
  label,
  detail,
  on,
  onClick,
}: {
  label: string;
  detail: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <p className="text-[15px] font-medium">{label}</p>
        <p className="text-xs text-muted">{detail}</p>
      </div>
      <Toggle on={on} onClick={onClick} />
    </div>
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
        className={`absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : 'translate-x-0'}`}
      />
    </button>
  );
}
