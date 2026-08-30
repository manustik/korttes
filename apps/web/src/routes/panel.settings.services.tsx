import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { ChevronRight, ImagePlus, PackagePlus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from '@/components/panel/settings-header';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi, adminUpload } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';
import type { Service, ServiceOption, Stylist } from '@/lib/types';
import { cn, formatPrice } from '@/lib/utils';

export const Route = createFileRoute('/panel/settings/services')({ component: ServicesPage });

type DraftOption = Omit<ServiceOption, 'id' | 'serviceId'> & { id?: string };
interface ServiceDraft {
  name: string;
  description: string;
  category: string;
  kind: 'standard' | 'combo';
  durationMinutes: number;
  price: string;
  minCancellationHours: string;
  intakePrompt: string;
  rebookIntervalWeeks: string;
  isActive: boolean;
  autoTotals: boolean;
  stylistIds: string[];
  comboServiceIds: string[];
  options: DraftOption[];
}

const EMPTY_DRAFT: ServiceDraft = {
  name: '',
  description: '',
  category: '',
  kind: 'standard',
  durationMinutes: 30,
  price: '',
  minCancellationHours: '',
  intakePrompt: '',
  rebookIntervalWeeks: '',
  isActive: true,
  autoTotals: false,
  stylistIds: [],
  comboServiceIds: [],
  options: [],
};

function draftFromService(service: Service): ServiceDraft {
  return {
    name: service.name,
    description: service.description ?? '',
    category: service.category ?? '',
    kind: service.kind,
    durationMinutes: service.durationMinutes,
    price: (service.priceCents / 100).toFixed(2).replace('.', ','),
    minCancellationHours: service.minCancellationHours?.toString() ?? '',
    intakePrompt: service.intakePrompt ?? '',
    rebookIntervalWeeks: service.rebookIntervalWeeks?.toString() ?? '',
    isActive: service.isActive,
    autoTotals: false,
    stylistIds: service.stylistIds ?? [],
    comboServiceIds: service.comboServiceIds ?? [],
    options: (service.options ?? []).map((option) => ({
      id: option.id,
      name: option.name,
      kind: option.kind,
      durationMinutes: option.durationMinutes,
      priceCents: option.priceCents,
      isDefault: option.isDefault,
      isActive: option.isActive,
      sortOrder: option.sortOrder,
    })),
  };
}

function ServicesPage() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Service | 'new' | null>(null);
  const servicesQuery = useQuery({
    queryKey: ['services'],
    queryFn: () => adminApi<{ services: Service[] }>('/services'),
  });
  const stylistsQuery = useQuery({
    queryKey: ['stylists'],
    queryFn: () => adminApi<{ stylists: Stylist[] }>('/stylists'),
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['services'] });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminApi(`/services/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      invalidate();
      toast.success(tx('Servicio eliminado'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  const services = servicesQuery.data?.services ?? [];
  const stylists = stylistsQuery.data?.stylists ?? [];

  return (
    <main className="safe-top px-5 pb-8">
      <SettingsHeader title={t('Servicios')} />
      <Button className="mb-4 w-full" onClick={() => setEditing('new')}>
        <Plus className="size-4" /> {t('Crear servicio o combo')}
      </Button>
      {servicesQuery.isLoading ? (
        <PageLoader />
      ) : services.length === 0 ? (
        <button
          type="button"
          onClick={() => setEditing('new')}
          className="w-full rounded-card border border-dashed border-hairline py-12 text-center"
        >
          <PackagePlus className="mx-auto size-7 text-muted" />
          <p className="mt-2 text-[15px] font-semibold">{t('Crea tu primer servicio')}</p>
          <p className="mt-1 text-sm text-muted">
            {t('El nombre, la duración y el precio son totalmente personalizables.')}
          </p>
        </button>
      ) : (
        <div className="flex flex-col gap-3">
          {services.map((service) => (
            <article
              key={service.id}
              className={cn(
                'overflow-hidden rounded-card border border-hairline bg-surface',
                !service.isActive && 'opacity-60',
              )}
            >
              <button
                type="button"
                onClick={() => setEditing(service)}
                className="flex w-full items-center gap-3 p-4 text-left"
              >
                {service.imageUrl ? (
                  <img
                    src={service.imageUrl}
                    alt=""
                    className="size-14 shrink-0 rounded-xl object-cover"
                  />
                ) : (
                  <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-lime/15 font-display text-xl font-bold">
                    {service.name.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[15px] font-semibold">{service.name}</span>
                    {service.kind === 'combo' ? (
                      <span className="rounded-full bg-ink px-2 py-0.5 text-[10px] font-bold uppercase text-paper">
                        {t('Combo')}
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-sm text-muted">
                    {service.durationMinutes} {t('min')} · {formatPrice(service.priceCents)}
                    {service.category ? ` · ${service.category}` : ''}
                  </span>
                  {service.options.length > 0 ? (
                    <span className="mt-1 block text-xs text-muted">
                      {service.options.length} {t('variantes o extras')}
                    </span>
                  ) : null}
                </span>
                <ChevronRight className="size-4 text-muted" />
              </button>
              <div className="flex border-t border-hairline">
                <button
                  type="button"
                  onClick={() => setEditing(service)}
                  className="flex flex-1 items-center justify-center gap-2 py-2.5 text-sm font-semibold"
                >
                  <Pencil className="size-3.5" /> {t('Editar')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`${t('Eliminar')}: ${service.name}?`)) {
                      deleteMutation.mutate(service.id);
                    }
                  }}
                  className="flex flex-1 items-center justify-center gap-2 border-l border-hairline py-2.5 text-sm font-semibold text-coral"
                >
                  <Trash2 className="size-3.5" /> {t('Eliminar')}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      {editing ? (
        <ServiceEditor
          key={editing === 'new' ? 'new' : editing.id}
          service={editing === 'new' ? null : editing}
          allServices={services}
          stylists={stylists}
          onClose={() => setEditing(null)}
          onSaved={() => {
            invalidate();
            setEditing(null);
          }}
        />
      ) : null}
    </main>
  );
}

function ServiceEditor({
  service,
  allServices,
  stylists,
  onClose,
  onSaved,
}: {
  service: Service | null;
  allServices: Service[];
  stylists: Stylist[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<ServiceDraft>(() =>
    service ? draftFromService(service) : { ...EMPTY_DRAFT, options: [] },
  );
  const [image, setImage] = useState<File | null>(null);
  const priceCents = Math.round(Number(draft.price.replace(',', '.')) * 100);
  const standardServices = useMemo(
    () => allServices.filter((item) => item.kind === 'standard' && item.id !== service?.id),
    [allServices, service?.id],
  );
  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        service: {
          name: draft.name.trim(),
          description: draft.description.trim() || null,
          category: draft.category.trim() || null,
          imageUrl: service?.imageUrl ?? null,
          kind: draft.kind,
          durationMinutes: draft.durationMinutes,
          priceCents,
          minCancellationHours: draft.minCancellationHours
            ? Number(draft.minCancellationHours)
            : null,
          intakePrompt: draft.intakePrompt.trim() || null,
          rebookIntervalWeeks: draft.rebookIntervalWeeks ? Number(draft.rebookIntervalWeeks) : null,
          isActive: draft.isActive,
          sortOrder: service?.sortOrder ?? allServices.length,
        },
        autoTotals: draft.kind === 'combo' && draft.autoTotals,
        options: draft.kind === 'standard' ? draft.options : [],
        comboServiceIds: draft.kind === 'combo' ? draft.comboServiceIds : [],
        stylistIds: draft.stylistIds,
      };
      const response = await adminApi<{ service: Service }>(
        service ? `/services/${service.id}/configuration` : '/services/configuration',
        { method: service ? 'PUT' : 'POST', body: JSON.stringify(payload) },
      );
      if (image) await adminUpload(`/services/${response.service.id}/image`, image);
      return response;
    },
    onSuccess: () => {
      toast.success(tx('Cambios guardados'));
      onSaved();
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.name.trim() || !Number.isFinite(priceCents)) return;
    if (draft.kind === 'combo' && draft.comboServiceIds.length < 2) {
      toast.error(tx('Un combo necesita al menos dos servicios'));
      return;
    }
    saveMutation.mutate();
  }
  function toggleId(key: 'stylistIds' | 'comboServiceIds', id: string) {
    setDraft((current) => ({
      ...current,
      [key]: current[key].includes(id)
        ? current[key].filter((value) => value !== id)
        : [...current[key], id],
    }));
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-paper">
      <form
        onSubmit={submit}
        className="safe-top safe-bottom mx-auto min-h-svh w-full px-5 pb-8 md:max-w-md"
      >
        <header className="sticky top-0 z-10 -mx-5 flex items-center justify-between border-b border-hairline bg-paper/95 px-5 py-3 backdrop-blur">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Cerrar')}
            className="flex size-10 items-center justify-center rounded-full hover:bg-paper-soft"
          >
            <X className="size-5" />
          </button>
          <h2 className="font-display text-lg font-bold">
            {service ? t('Editar servicio') : t('Nuevo servicio')}
          </h2>
          <Button type="submit" size="sm" disabled={saveMutation.isPending}>
            {t('Guardar')}
          </Button>
        </header>
        <section className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-card bg-ink p-1">
            {(['standard', 'combo'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setDraft((current) => ({ ...current, kind }))}
                className={cn(
                  'min-h-10 rounded-xl text-sm font-bold transition-colors',
                  draft.kind === kind ? 'bg-lime text-ink' : 'text-paper/70',
                )}
              >
                {kind === 'standard' ? t('Servicio') : t('Combo')}
              </button>
            ))}
          </div>
          <Field label={t('Nombre')}>
            <Input
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              placeholder={t('Ej. Corte y barba')}
            />
          </Field>
          <Field
            label={t('Categoría')}
            hint={t('Texto libre, por ejemplo: Cabello, Barba o Color')}
          >
            <Input
              value={draft.category}
              onChange={(event) => setDraft({ ...draft, category: event.target.value })}
              placeholder={t('Cabello')}
            />
          </Field>
          <div>
            <p className="mb-1.5 text-sm font-medium">{t('Descripción')}</p>
            <textarea
              value={draft.description}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })}
              rows={3}
              maxLength={600}
              className="w-full rounded-xl border border-hairline bg-surface p-3 text-[16px] outline-none focus:border-ink"
              placeholder={t('Explica qué incluye el servicio')}
            />
          </div>
          <label className="flex cursor-pointer items-center gap-3 rounded-card border border-dashed border-hairline bg-surface p-4">
            <span className="flex size-11 items-center justify-center rounded-xl bg-lime/15">
              <ImagePlus className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{t('Foto del servicio')}</span>
              <span className="block truncate text-xs text-muted">
                {image?.name ?? (service?.imageUrl ? t('Cambiar imagen') : t('PNG, JPG o WebP'))}
              </span>
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => setImage(event.target.files?.[0] ?? null)}
            />
          </label>

          {draft.kind === 'combo' ? (
            <Section title={t('Servicios incluidos')}>
              <p className="mb-3 text-sm text-muted">
                {t('Elige al menos dos servicios. Korttes bloqueará el tiempo completo del combo.')}
              </p>
              <div className="flex flex-col gap-2">
                {standardServices.map((item) => (
                  <ToggleRow
                    key={item.id}
                    label={item.name}
                    detail={`${item.durationMinutes} min · ${formatPrice(item.priceCents)}`}
                    active={draft.comboServiceIds.includes(item.id)}
                    onClick={() => toggleId('comboServiceIds', item.id)}
                  />
                ))}
              </div>
              <label className="mt-3 flex items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={draft.autoTotals}
                  onChange={(event) => setDraft({ ...draft, autoTotals: event.target.checked })}
                  className="size-5 accent-[#ccff00]"
                />
                {t('Calcular duración y precio sumando los servicios')}
              </label>
            </Section>
          ) : (
            <OptionsEditor
              options={draft.options}
              onChange={(options) => setDraft({ ...draft, options })}
            />
          )}

          <Section title={t('Precio y duración')}>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('Duración (min)')} hint={t('Intervalos de 5 minutos')}>
                <Input
                  type="number"
                  min={5}
                  max={480}
                  step={5}
                  value={draft.durationMinutes}
                  disabled={draft.kind === 'combo' && draft.autoTotals}
                  onChange={(event) =>
                    setDraft({ ...draft, durationMinutes: Number(event.target.value) })
                  }
                />
              </Field>
              <Field label={t('Precio (€)')}>
                <Input
                  inputMode="decimal"
                  value={draft.price}
                  disabled={draft.kind === 'combo' && draft.autoTotals}
                  onChange={(event) => setDraft({ ...draft, price: event.target.value })}
                  placeholder="25,00"
                />
              </Field>
            </div>
          </Section>

          <Section title={t('Profesionales')}>
            <p className="mb-3 text-sm text-muted">
              {draft.stylistIds.length === 0
                ? t('Ahora mismo lo pueden realizar todos.')
                : t('Solo podrán realizarlo los profesionales seleccionados.')}
            </p>
            <div className="flex flex-wrap gap-2">
              <ChoiceChip
                active={draft.stylistIds.length === 0}
                label={t('Todos')}
                onClick={() => setDraft({ ...draft, stylistIds: [] })}
              />
              {stylists.map((stylist) => (
                <ChoiceChip
                  key={stylist.id}
                  active={draft.stylistIds.includes(stylist.id)}
                  label={stylist.name}
                  onClick={() => toggleId('stylistIds', stylist.id)}
                />
              ))}
            </div>
          </Section>

          <Section title={t('Reglas propias')}>
            <div className="space-y-3">
              <Field
                label={t('Cancelación mínima (horas)')}
                hint={t('Vacío para usar la regla general del negocio')}
              >
                <Input
                  type="number"
                  min={0}
                  max={168}
                  value={draft.minCancellationHours}
                  onChange={(event) =>
                    setDraft({ ...draft, minCancellationHours: event.target.value })
                  }
                />
              </Field>
              <Field label={t('Volver a reservar después de (semanas)')}>
                <Input
                  type="number"
                  min={1}
                  max={104}
                  value={draft.rebookIntervalWeeks}
                  onChange={(event) =>
                    setDraft({ ...draft, rebookIntervalWeeks: event.target.value })
                  }
                />
              </Field>
              <Field
                label={t('Pregunta antes de reservar')}
                hint={t('Ej. ¿Tienes alguna alergia o preferencia?')}
              >
                <Input
                  value={draft.intakePrompt}
                  onChange={(event) => setDraft({ ...draft, intakePrompt: event.target.value })}
                />
              </Field>
            </div>
          </Section>
          <ToggleRow
            label={t('Servicio visible y reservable')}
            active={draft.isActive}
            onClick={() => setDraft({ ...draft, isActive: !draft.isActive })}
          />
        </section>
      </form>
    </div>
  );
}

function OptionsEditor({
  options,
  onChange,
}: {
  options: DraftOption[];
  onChange: (options: DraftOption[]) => void;
}) {
  const { t } = useI18n();
  function add(kind: 'variant' | 'extra') {
    onChange([
      ...options,
      {
        kind,
        name: '',
        durationMinutes: kind === 'variant' ? 30 : 5,
        priceCents: 0,
        isDefault: kind === 'variant' && !options.some((option) => option.kind === 'variant'),
        isActive: true,
        sortOrder: options.length,
      },
    ]);
  }
  return (
    <Section title={t('Variantes y extras')}>
      <p className="mb-3 text-sm text-muted">
        {t('Una variante sustituye precio y duración. Un extra los añade al servicio.')}
      </p>
      <div className="space-y-3">
        {options.map((option, index) => (
          <div
            key={option.id ?? `${option.kind}-${index}`}
            className="rounded-xl bg-paper-soft p-3"
          >
            <div className="mb-2 flex items-center gap-2">
              <span className="rounded-full bg-ink px-2 py-0.5 text-[10px] font-bold uppercase text-paper">
                {option.kind === 'variant' ? t('Variante') : t('Extra')}
              </span>
              <button
                type="button"
                aria-label={t('Eliminar')}
                onClick={() => onChange(options.filter((_, optionIndex) => optionIndex !== index))}
                className="ml-auto text-coral"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
            <Input
              value={option.name}
              placeholder={option.kind === 'variant' ? t('Ej. Pelo largo') : t('Ej. Mascarilla')}
              onChange={(event) =>
                onChange(
                  options.map((item, optionIndex) =>
                    optionIndex === index ? { ...item, name: event.target.value } : item,
                  ),
                )
              }
            />
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Input
                type="number"
                min={option.kind === 'variant' ? 5 : 0}
                max={480}
                step={5}
                value={option.durationMinutes}
                aria-label={t('Duración (min)')}
                onChange={(event) =>
                  onChange(
                    options.map((item, optionIndex) =>
                      optionIndex === index
                        ? { ...item, durationMinutes: Number(event.target.value) }
                        : item,
                    ),
                  )
                }
              />
              <Input
                type="number"
                min={0}
                step="0.01"
                value={(option.priceCents / 100).toFixed(2)}
                aria-label={t('Precio (€)')}
                onChange={(event) =>
                  onChange(
                    options.map((item, optionIndex) =>
                      optionIndex === index
                        ? { ...item, priceCents: Math.round(Number(event.target.value) * 100) }
                        : item,
                    ),
                  )
                }
              />
            </div>
            {option.kind === 'variant' ? (
              <label className="mt-2 flex items-center gap-2 text-xs text-muted">
                <input
                  type="radio"
                  checked={option.isDefault}
                  onChange={() =>
                    onChange(
                      options.map((item, optionIndex) => ({
                        ...item,
                        isDefault: item.kind === 'variant' ? optionIndex === index : item.isDefault,
                      })),
                    )
                  }
                />
                {t('Seleccionada por defecto')}
              </label>
            ) : null}
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => add('variant')}>
          <Plus className="size-4" /> {t('Variante')}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => add('extra')}>
          <Plus className="size-4" /> {t('Extra')}
        </Button>
      </div>
    </Section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-card border border-hairline bg-surface p-4">
      <h3 className="mb-3 font-display text-base font-bold">{title}</h3>
      {children}
    </section>
  );
}

function ToggleRow({
  label,
  detail,
  active,
  onClick,
}: {
  label: string;
  detail?: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-xl border border-hairline bg-surface px-3 py-3 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{label}</span>
        {detail ? <span className="block text-xs text-muted">{detail}</span> : null}
      </span>
      <span
        className={cn(
          'relative h-7 w-12 shrink-0 rounded-full transition-colors',
          active ? 'bg-lime' : 'bg-line',
        )}
      >
        <span
          className={cn(
            'absolute top-1 size-5 rounded-full shadow transition-all',
            active ? 'left-6 bg-ink' : 'left-1 bg-white',
          )}
        />
      </span>
    </button>
  );
}

function ChoiceChip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full border px-3 py-2 text-sm font-semibold transition-colors',
        active ? 'border-ink bg-ink text-paper' : 'border-hairline bg-surface text-muted',
      )}
    >
      {label}
    </button>
  );
}
