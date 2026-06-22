import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from '@/components/panel/settings-header';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';
import type { Service, Stylist } from '@/lib/types';
import { cn, formatPrice } from '@/lib/utils';

export const Route = createFileRoute('/panel/settings/services')({
  component: ServicesPage,
});

function ServicesPage() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [duration, setDuration] = useState(30);
  const [price, setPrice] = useState('');

  const servicesQuery = useQuery({
    queryKey: ['services'],
    queryFn: () => adminApi<{ services: Service[] }>('/services'),
  });
  const stylistsQuery = useQuery({
    queryKey: ['stylists'],
    queryFn: () => adminApi<{ stylists: Stylist[] }>('/stylists'),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['services'] });
  const onError = () => toast.error(tx('No se ha podido guardar'));

  const setStylists = useMutation({
    mutationFn: ({ serviceId, stylistIds }: { serviceId: string; stylistIds: string[] }) =>
      adminApi(`/services/${serviceId}/stylists`, {
        method: 'PUT',
        body: JSON.stringify({ stylistIds }),
      }),
    onSuccess: invalidate,
    onError,
  });

  const addMutation = useMutation({
    mutationFn: () =>
      adminApi('/services', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          durationMinutes: duration,
          priceCents: Math.round(Number(price.replace(',', '.')) * 100),
        }),
      }),
    onSuccess: () => {
      setName('');
      setPrice('');
      invalidate();
    },
    onError,
  });

  const toggleMutation = useMutation({
    mutationFn: (s: Service) =>
      adminApi(`/services/${s.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !s.isActive }),
      }),
    onSuccess: invalidate,
    onError,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminApi(`/services/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
    onError,
  });

  function onAdd(e: FormEvent) {
    e.preventDefault();
    const priceNumber = Number(price.replace(',', '.'));
    if (name.trim().length >= 2 && !Number.isNaN(priceNumber)) addMutation.mutate();
  }

  const services = servicesQuery.data?.services ?? [];
  const activeStylists = (stylistsQuery.data?.stylists ?? []).filter((s) => s.isActive);

  return (
    <main className="safe-top px-5 pb-8">
      <SettingsHeader title={t('Servicios')} />

      <form
        onSubmit={onAdd}
        className="mb-5 flex flex-col gap-3 rounded-card border border-hairline bg-surface p-4"
      >
        <Field label={t('Nombre')} placeholder={t('Corte de pelo')}>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('Corte de pelo')}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Duración (min)')}>
            <select
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="h-12 w-full rounded-xl border border-hairline bg-surface px-3 text-[15px] outline-none focus:border-ink"
            >
              {[15, 30, 45, 60, 75, 90, 120, 150, 180].map((m) => (
                <option key={m} value={m}>
                  {m} {t('min')}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('Precio (€)')}>
            <Input
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="18"
            />
          </Field>
        </div>
        <Button
          type="submit"
          disabled={name.trim().length < 2 || !price.trim() || addMutation.isPending}
        >
          <Plus className="size-4" />
          {t('Añadir')}
        </Button>
      </form>

      {servicesQuery.isLoading ? (
        <PageLoader />
      ) : services.length === 0 ? (
        <p className="rounded-card border border-dashed border-hairline py-10 text-center text-[15px] text-muted">
          {t('Aún no tienes ningún servicio')}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-surface">
          {services.map((s) => {
            const assigned = s.stylistIds ?? [];
            return (
              <li key={s.id} className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <p className={cn('text-[15px] font-medium', !s.isActive && 'text-muted')}>
                      {s.name}
                    </p>
                    <p className="text-xs text-muted">
                      {s.durationMinutes} {t('min')} · {formatPrice(s.priceCents)}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={s.isActive}
                    onClick={() => toggleMutation.mutate(s)}
                    className={cn(
                      'relative h-7 w-12 rounded-full transition-colors',
                      s.isActive ? 'bg-lime' : 'bg-line',
                    )}
                  >
                    <span
                      className={cn(
                        'absolute top-1 size-5 rounded-full shadow transition-all',
                        s.isActive ? 'left-6 bg-ink' : 'left-1 bg-white',
                      )}
                    />
                  </button>
                  <button
                    type="button"
                    aria-label={t('Eliminar')}
                    onClick={() => {
                      if (window.confirm(`${t('Eliminar')}: ${s.name}?`))
                        deleteMutation.mutate(s.id);
                    }}
                    className="flex size-10 items-center justify-center rounded-full text-muted hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>

                {/* Which stylists perform this service (only when there's a team). */}
                {activeStylists.length > 1 ? (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <ServiceChip
                      label={t('Todos')}
                      active={assigned.length === 0}
                      onClick={() => setStylists.mutate({ serviceId: s.id, stylistIds: [] })}
                    />
                    {activeStylists.map((st) => {
                      const on = assigned.includes(st.id);
                      return (
                        <ServiceChip
                          key={st.id}
                          label={st.name}
                          active={on}
                          onClick={() =>
                            setStylists.mutate({
                              serviceId: s.id,
                              stylistIds: on
                                ? assigned.filter((id) => id !== st.id)
                                : [...assigned, st.id],
                            })
                          }
                        />
                      );
                    })}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}

function ServiceChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
        active ? 'border-ink bg-ink text-paper' : 'border-hairline bg-surface text-muted',
      )}
    >
      {label}
    </button>
  );
}
