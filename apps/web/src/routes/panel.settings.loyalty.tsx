import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Gift, Megaphone, Plus, Sparkles, Stamp, Trash2, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from '@/components/panel/settings-header';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';
import type { Service } from '@/lib/types';
import { cn, formatPrice } from '@/lib/utils';

export const Route = createFileRoute('/panel/settings/loyalty')({
  component: LoyaltyPage,
});

type Tab = 'programs' | 'offers' | 'promotions' | 'automation';

interface CrmSettings {
  birthdayCampaignEnabled: boolean;
  birthdayCampaignMessage: string | null;
  clientReferralEnabled: boolean;
  clientReferralReward: string | null;
  clientReferralWelcomeReward: string | null;
  vipVisitThreshold: number;
  vipSpendThresholdCents: number;
  inactiveAfterDays: number;
}

interface LoyaltyProgram {
  id: string;
  serviceId: string | null;
  name: string;
  metric: 'visits' | 'spend' | 'service_visits';
  threshold: number;
  reward: string;
  isActive: boolean;
}

interface ClientOffer {
  id: string;
  serviceId: string | null;
  kind: 'pack' | 'membership' | 'gift_card';
  name: string;
  description: string | null;
  priceCents: number;
  includedUnits: number | null;
  balanceCents: number | null;
  validityDays: number | null;
  isActive: boolean;
}

interface Promotion {
  id: string;
  serviceId: string | null;
  name: string;
  kind: 'low_demand' | 'last_minute' | 'manual';
  discountPercent: number | null;
  discountCents: number | null;
  daysOfWeek: number[];
  startsAtTime: string | null;
  endsAtTime: string | null;
  startsOn: string | null;
  endsOn: string | null;
  maxLeadHours: number | null;
  isActive: boolean;
}

interface ReferralRow {
  id: string;
  rewardedAt: string | null;
}

const TAB_ITEMS: { id: Tab; label: string; icon: typeof Stamp }[] = [
  { id: 'programs', label: 'Fidelidad', icon: Stamp },
  { id: 'offers', label: 'Bonos', icon: Gift },
  { id: 'promotions', label: 'Promociones', icon: Megaphone },
  { id: 'automation', label: 'CRM', icon: Users },
];

const selectCls =
  'h-12 w-full rounded-chip border border-hairline bg-surface px-3 text-[15px] outline-none focus:border-ink';

function LoyaltyPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>('programs');
  const servicesQuery = useQuery({
    queryKey: ['services'],
    queryFn: () => adminApi<{ services: Service[] }>('/services'),
  });
  const services = (servicesQuery.data?.services ?? []).filter((service) => service.isActive);

  return (
    <main className="safe-top px-5 pb-10">
      <SettingsHeader title={t('CRM y fidelización')} />
      <p className="mb-4 text-sm leading-relaxed text-muted">
        {t(
          'Premia la recurrencia, crea bonos y llena horas con menos demanda sin procesar pagos entre usuarios.',
        )}
      </p>

      <div className="-mx-5 mb-5 overflow-x-auto px-5 pb-1">
        <div className="flex min-w-max gap-2">
          {TAB_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                'flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold',
                tab === id
                  ? 'border-ink bg-ink text-paper'
                  : 'border-hairline bg-surface text-muted',
              )}
            >
              <Icon className="size-4" />
              {t(label)}
            </button>
          ))}
        </div>
      </div>

      {servicesQuery.isLoading ? <PageLoader /> : null}
      {tab === 'programs' ? <ProgramsPanel services={services} /> : null}
      {tab === 'offers' ? <OffersPanel services={services} /> : null}
      {tab === 'promotions' ? <PromotionsPanel services={services} /> : null}
      {tab === 'automation' ? <AutomationPanel /> : null}
    </main>
  );
}

function ProgramsPanel({ services }: { services: Service[] }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['loyalty-programs'],
    queryFn: () => adminApi<{ programs: LoyaltyProgram[] }>('/crm/loyalty-programs'),
  });
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [metric, setMetric] = useState<LoyaltyProgram['metric']>('visits');
  const [threshold, setThreshold] = useState('5');
  const [reward, setReward] = useState('');
  const [serviceId, setServiceId] = useState('');

  const create = useMutation({
    mutationFn: () =>
      adminApi('/crm/loyalty-programs', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          metric,
          threshold: metric === 'spend' ? Math.round(Number(threshold) * 100) : Number(threshold),
          reward: reward.trim(),
          serviceId: metric === 'service_visits' ? serviceId : null,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['loyalty-programs'] });
      setOpen(false);
      setName('');
      setReward('');
      toast.success(tx('Programa creado'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  const toggle = useMutation({
    mutationFn: (program: LoyaltyProgram) =>
      adminApi(`/crm/loyalty-programs/${program.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !program.isActive }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['loyalty-programs'] }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => adminApi(`/crm/loyalty-programs/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['loyalty-programs'] }),
    onError: () => toast.error(tx('No se puede eliminar un programa que ya tiene historial')),
  });
  const valid =
    name.trim().length >= 2 &&
    reward.trim().length >= 2 &&
    Number(threshold) > 0 &&
    (metric !== 'service_visits' || Boolean(serviceId));

  return (
    <PanelSection
      title={t('Programas de fidelidad')}
      description={t(
        'Puedes tener varias reglas activas a la vez: por visitas, gasto o un servicio concreto.',
      )}
      action={<AddButton open={open} setOpen={setOpen} />}
    >
      {open ? (
        <div className="mb-4 flex flex-col gap-3 rounded-card border border-lime/60 bg-lime/5 p-4">
          <Field
            label={t('Nombre del programa')}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Field label={t('Cómo se consigue')}>
            <select
              className={selectCls}
              value={metric}
              onChange={(event) => setMetric(event.target.value as LoyaltyProgram['metric'])}
            >
              <option value="visits">{t('Número de visitas')}</option>
              <option value="spend">{t('Gasto acumulado')}</option>
              <option value="service_visits">{t('Visitas de un servicio')}</option>
            </select>
          </Field>
          {metric === 'service_visits' ? (
            <ServiceSelect value={serviceId} onChange={setServiceId} services={services} />
          ) : null}
          <Field
            label={metric === 'spend' ? t('Importe objetivo (€)') : t('Visitas necesarias')}
            type="number"
            min={1}
            step={metric === 'spend' ? '0.01' : '1'}
            value={threshold}
            onChange={(event) => setThreshold(event.target.value)}
          />
          <Field
            label={t('Recompensa')}
            placeholder={t('Ej. Corte gratis o 20 % de descuento')}
            value={reward}
            onChange={(event) => setReward(event.target.value)}
          />
          <FormActions
            onCancel={() => setOpen(false)}
            onSave={() => create.mutate()}
            pending={create.isPending}
            valid={valid}
          />
        </div>
      ) : null}

      <ListEmpty
        loading={query.isLoading}
        empty={!query.data?.programs.length}
        text={t('Aún no has creado programas de fidelidad.')}
      />
      <div className="flex flex-col gap-2">
        {query.data?.programs.map((program) => (
          <ItemCard key={program.id} active={program.isActive}>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{program.name}</p>
              <p className="mt-0.5 text-sm text-muted">
                {program.metric === 'spend'
                  ? `${formatPrice(program.threshold)} → ${program.reward}`
                  : `${program.threshold} ${t('visitas')} → ${program.reward}`}
              </p>
            </div>
            <MiniToggle on={program.isActive} onClick={() => toggle.mutate(program)} />
            <DeleteButton onClick={() => remove.mutate(program.id)} />
          </ItemCard>
        ))}
      </div>
    </PanelSection>
  );
}

function OffersPanel({ services }: { services: Service[] }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['client-offers'],
    queryFn: () => adminApi<{ offers: ClientOffer[] }>('/crm/offers'),
  });
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ClientOffer['kind']>('pack');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [price, setPrice] = useState('');
  const [units, setUnits] = useState('5');
  const [balance, setBalance] = useState('');
  const [validity, setValidity] = useState('180');

  const create = useMutation({
    mutationFn: () =>
      adminApi('/crm/offers', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          name: name.trim(),
          description: description.trim() || null,
          serviceId: serviceId || null,
          priceCents: Math.round(Number(price || 0) * 100),
          includedUnits: kind === 'gift_card' ? null : Number(units || 0) || null,
          balanceCents: kind === 'gift_card' ? Math.round(Number(balance || 0) * 100) : null,
          validityDays: Number(validity || 0) || null,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['client-offers'] });
      setOpen(false);
      setName('');
      setDescription('');
      toast.success(tx('Bono creado'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  const toggle = useMutation({
    mutationFn: (offer: ClientOffer) =>
      adminApi(`/crm/offers/${offer.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !offer.isActive }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['client-offers'] }),
  });
  const valid =
    name.trim().length >= 2 &&
    Number(price) >= 0 &&
    (kind === 'gift_card' ? Number(balance) > 0 : Number(units) >= 1);

  return (
    <PanelSection
      title={t('Bonos, membresías y tarjetas regalo')}
      description={t(
        'Korttes registra el saldo y los usos. El cobro se realiza directamente en el establecimiento.',
      )}
      action={<AddButton open={open} setOpen={setOpen} />}
    >
      {open ? (
        <div className="mb-4 flex flex-col gap-3 rounded-card border border-lime/60 bg-lime/5 p-4">
          <Field label={t('Tipo')}>
            <select
              className={selectCls}
              value={kind}
              onChange={(event) => setKind(event.target.value as ClientOffer['kind'])}
            >
              <option value="pack">{t('Bono de sesiones')}</option>
              <option value="membership">{t('Membresía')}</option>
              <option value="gift_card">{t('Tarjeta regalo')}</option>
            </select>
          </Field>
          <Field
            label={t('Nombre')}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Field
            label={t('Descripción')}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
          <ServiceSelect optional value={serviceId} onChange={setServiceId} services={services} />
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={t('Precio de venta (€)')}
              type="number"
              min="0"
              step="0.01"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
            />
            {kind === 'gift_card' ? (
              <Field
                label={t('Saldo (€)')}
                type="number"
                min="0"
                step="0.01"
                value={balance}
                onChange={(event) => setBalance(event.target.value)}
              />
            ) : (
              <Field
                label={t('Usos incluidos')}
                type="number"
                min="1"
                value={units}
                onChange={(event) => setUnits(event.target.value)}
              />
            )}
          </div>
          <Field
            label={t('Validez en días')}
            type="number"
            min="1"
            value={validity}
            onChange={(event) => setValidity(event.target.value)}
          />
          <FormActions
            onCancel={() => setOpen(false)}
            onSave={() => create.mutate()}
            pending={create.isPending}
            valid={valid}
          />
        </div>
      ) : null}

      <ListEmpty
        loading={query.isLoading}
        empty={!query.data?.offers.length}
        text={t('Aún no has creado bonos ni membresías.')}
      />
      <div className="flex flex-col gap-2">
        {query.data?.offers.map((offer) => (
          <ItemCard key={offer.id} active={offer.isActive}>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-lime/20">
              <Gift className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{offer.name}</p>
              <p className="mt-0.5 text-sm text-muted">
                {formatPrice(offer.priceCents)}
                {offer.includedUnits ? ` · ${offer.includedUnits} ${t('usos')}` : ''}
                {offer.balanceCents != null
                  ? ` · ${formatPrice(offer.balanceCents)} ${t('de saldo')}`
                  : ''}
              </p>
            </div>
            <MiniToggle on={offer.isActive} onClick={() => toggle.mutate(offer)} />
          </ItemCard>
        ))}
      </div>
    </PanelSection>
  );
}

function PromotionsPanel({ services }: { services: Service[] }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['promotions'],
    queryFn: () => adminApi<{ promotions: Promotion[] }>('/promotions'),
  });
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Promotion['kind']>('low_demand');
  const [serviceId, setServiceId] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [discount, setDiscount] = useState('10');
  const [days, setDays] = useState<number[]>([]);
  const [startsAtTime, setStartsAtTime] = useState('');
  const [endsAtTime, setEndsAtTime] = useState('');
  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [leadHours, setLeadHours] = useState('24');

  const create = useMutation({
    mutationFn: () =>
      adminApi('/promotions', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          kind,
          serviceId: serviceId || null,
          discountPercent: discountType === 'percent' ? Number(discount) : null,
          discountCents: discountType === 'fixed' ? Math.round(Number(discount) * 100) : null,
          daysOfWeek: days,
          startsAtTime: startsAtTime || null,
          endsAtTime: endsAtTime || null,
          startsOn: startsOn || null,
          endsOn: endsOn || null,
          maxLeadHours: kind === 'last_minute' ? Number(leadHours) : null,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['promotions'] });
      setOpen(false);
      setName('');
      toast.success(tx('Promoción creada'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  const toggle = useMutation({
    mutationFn: (promotion: Promotion) =>
      adminApi(`/promotions/${promotion.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !promotion.isActive }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['promotions'] }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => adminApi(`/promotions/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['promotions'] }),
  });
  const valid =
    name.trim().length >= 2 &&
    Number(discount) > 0 &&
    (discountType !== 'percent' || Number(discount) <= 100) &&
    (!startsAtTime || !endsAtTime || endsAtTime > startsAtTime) &&
    (!startsOn || !endsOn || endsOn >= startsOn);

  return (
    <PanelSection
      title={t('Promociones automáticas')}
      description={t(
        'El descuento se aplica al precio mostrado al cliente cuando la fecha, hora y servicio cumplen tus reglas.',
      )}
      action={<AddButton open={open} setOpen={setOpen} />}
    >
      {open ? (
        <div className="mb-4 flex flex-col gap-3 rounded-card border border-lime/60 bg-lime/5 p-4">
          <Field
            label={t('Nombre')}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Field label={t('Objetivo')}>
            <select
              className={selectCls}
              value={kind}
              onChange={(event) => setKind(event.target.value as Promotion['kind'])}
            >
              <option value="low_demand">{t('Horas con poca demanda')}</option>
              <option value="last_minute">{t('Última hora')}</option>
              <option value="manual">{t('Campaña por fechas')}</option>
            </select>
          </Field>
          <ServiceSelect optional value={serviceId} onChange={setServiceId} services={services} />
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('Tipo de descuento')}>
              <select
                className={selectCls}
                value={discountType}
                onChange={(event) => setDiscountType(event.target.value as 'percent' | 'fixed')}
              >
                <option value="percent">{t('Porcentaje')}</option>
                <option value="fixed">{t('Importe fijo')}</option>
              </select>
            </Field>
            <Field
              label={discountType === 'percent' ? t('Descuento (%)') : t('Descuento (€)')}
              type="number"
              min="1"
              step={discountType === 'percent' ? '1' : '0.01'}
              value={discount}
              onChange={(event) => setDiscount(event.target.value)}
            />
          </div>
          <div>
            <p className="mb-2 text-[13px] font-semibold tracking-wide">{t('Días de la semana')}</p>
            <div className="grid grid-cols-7 gap-1">
              {[
                { day: 0, label: 'D' },
                { day: 1, label: 'L' },
                { day: 2, label: 'M' },
                { day: 3, label: 'X' },
                { day: 4, label: 'J' },
                { day: 5, label: 'V' },
                { day: 6, label: 'S' },
              ].map(({ label, day }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() =>
                    setDays((current) =>
                      current.includes(day)
                        ? current.filter((value) => value !== day)
                        : [...current, day],
                    )
                  }
                  className={cn(
                    'aspect-square rounded-xl border text-xs font-bold',
                    days.includes(day)
                      ? 'border-ink bg-ink text-paper'
                      : 'border-hairline bg-surface',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs text-muted">{t('Sin selección significa cualquier día.')}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={t('Desde la hora')}
              type="time"
              value={startsAtTime}
              onChange={(event) => setStartsAtTime(event.target.value)}
            />
            <Field
              label={t('Hasta la hora')}
              type="time"
              value={endsAtTime}
              onChange={(event) => setEndsAtTime(event.target.value)}
            />
            <Field
              label={t('Desde la fecha')}
              type="date"
              value={startsOn}
              onChange={(event) => setStartsOn(event.target.value)}
            />
            <Field
              label={t('Hasta la fecha')}
              type="date"
              value={endsOn}
              onChange={(event) => setEndsOn(event.target.value)}
            />
          </div>
          {kind === 'last_minute' ? (
            <Field
              label={t('Máximo de horas antes de la cita')}
              type="number"
              min="1"
              value={leadHours}
              onChange={(event) => setLeadHours(event.target.value)}
            />
          ) : null}
          <FormActions
            onCancel={() => setOpen(false)}
            onSave={() => create.mutate()}
            pending={create.isPending}
            valid={valid}
          />
        </div>
      ) : null}

      <ListEmpty
        loading={query.isLoading}
        empty={!query.data?.promotions.length}
        text={t('Aún no has creado promociones.')}
      />
      <div className="flex flex-col gap-2">
        {query.data?.promotions.map((promotion) => (
          <ItemCard key={promotion.id} active={promotion.isActive}>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-coral/10 text-coral">
              <Sparkles className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{promotion.name}</p>
              <p className="mt-0.5 text-sm text-muted">
                {promotion.discountPercent != null
                  ? `-${promotion.discountPercent} %`
                  : `-${formatPrice(promotion.discountCents ?? 0)}`}
                {promotion.startsAtTime
                  ? ` · ${promotion.startsAtTime.slice(0, 5)}–${promotion.endsAtTime?.slice(0, 5)}`
                  : ''}
              </p>
            </div>
            <MiniToggle on={promotion.isActive} onClick={() => toggle.mutate(promotion)} />
            <DeleteButton onClick={() => remove.mutate(promotion.id)} />
          </ItemCard>
        ))}
      </div>
    </PanelSection>
  );
}

function AutomationPanel() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['crm-settings'],
    queryFn: () => adminApi<CrmSettings>('/crm/settings'),
  });
  const referrals = useQuery({
    queryKey: ['client-referrals'],
    queryFn: () => adminApi<{ referrals: ReferralRow[] }>('/crm/referrals'),
  });
  const [form, setForm] = useState<CrmSettings>({
    birthdayCampaignEnabled: false,
    birthdayCampaignMessage: '',
    clientReferralEnabled: false,
    clientReferralReward: '',
    clientReferralWelcomeReward: '',
    vipVisitThreshold: 8,
    vipSpendThresholdCents: 30000,
    inactiveAfterDays: 90,
  });
  useEffect(() => {
    if (query.data) setForm(query.data);
  }, [query.data]);
  const save = useMutation({
    mutationFn: () =>
      adminApi('/crm/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          ...form,
          birthdayCampaignMessage: form.birthdayCampaignMessage?.trim() || null,
          clientReferralReward: form.clientReferralReward?.trim() || null,
          clientReferralWelcomeReward: form.clientReferralWelcomeReward?.trim() || null,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['crm-settings'] });
      toast.success(tx('Cambios guardados'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  if (query.isLoading) return <PageLoader />;
  return (
    <div className="flex flex-col gap-4">
      <PanelSection
        title={t('Segmentación automática')}
        description={t('Estos límites alimentan los filtros VIP e inactivos de Clientes.')}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={t('VIP desde visitas')}
            type="number"
            min="1"
            value={form.vipVisitThreshold}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                vipVisitThreshold: Number(event.target.value),
              }))
            }
          />
          <Field
            label={t('VIP desde gasto (€)')}
            type="number"
            min="0"
            step="0.01"
            value={form.vipSpendThresholdCents / 100}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                vipSpendThresholdCents: Math.round(Number(event.target.value) * 100),
              }))
            }
          />
        </div>
        <Field
          className="mt-3"
          label={t('Cliente inactivo después de días')}
          type="number"
          min="1"
          value={form.inactiveAfterDays}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              inactiveAfterDays: Number(event.target.value),
            }))
          }
        />
      </PanelSection>

      <PanelSection
        title={t('Cumpleaños')}
        description={t('Envía una notificación push solo a clientes que aceptaron comunicaciones.')}
      >
        <SettingToggle
          label={t('Activar campaña de cumpleaños')}
          on={form.birthdayCampaignEnabled}
          onClick={() =>
            setForm((current) => ({
              ...current,
              birthdayCampaignEnabled: !current.birthdayCampaignEnabled,
            }))
          }
        />
        {form.birthdayCampaignEnabled ? (
          <Field
            className="mt-3"
            label={t('Mensaje')}
            placeholder={t('Ej. Tenemos un detalle para celebrar contigo')}
            value={form.birthdayCampaignMessage ?? ''}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                birthdayCampaignMessage: event.target.value,
              }))
            }
          />
        ) : null}
      </PanelSection>

      <PanelSection
        title={t('Recomienda y gana')}
        description={t(
          'El cliente comparte su código. Las recompensas las define y entrega el establecimiento.',
        )}
      >
        <SettingToggle
          label={t('Activar recomendaciones entre clientes')}
          on={form.clientReferralEnabled}
          onClick={() =>
            setForm((current) => ({
              ...current,
              clientReferralEnabled: !current.clientReferralEnabled,
            }))
          }
        />
        {form.clientReferralEnabled ? (
          <div className="mt-3 flex flex-col gap-3">
            <Field
              label={t('Premio para quien recomienda')}
              value={form.clientReferralReward ?? ''}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  clientReferralReward: event.target.value,
                }))
              }
            />
            <Field
              label={t('Bienvenida para el nuevo cliente')}
              value={form.clientReferralWelcomeReward ?? ''}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  clientReferralWelcomeReward: event.target.value,
                }))
              }
            />
          </div>
        ) : null}
        <p className="mt-3 text-xs text-muted">
          {t('{n} recomendaciones registradas · {r} recompensadas')
            .replace('{n}', String(referrals.data?.referrals.length ?? 0))
            .replace(
              '{r}',
              String(referrals.data?.referrals.filter((row) => row.rewardedAt).length ?? 0),
            )}
        </p>
      </PanelSection>

      <Button size="lg" disabled={save.isPending} onClick={() => save.mutate()}>
        {save.isPending ? t('Guardando…') : t('Guardar')}
      </Button>
    </div>
  );
}

function PanelSection({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-3 flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold">{title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">{description}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function AddButton({ open, setOpen }: { open: boolean; setOpen: (value: boolean) => void }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={() => setOpen(!open)}
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lime"
      aria-label={t('Añadir')}
    >
      <Plus className={cn('size-4 transition-transform', open && 'rotate-45')} />
    </button>
  );
}

function ServiceSelect({
  value,
  onChange,
  services,
  optional,
}: {
  value: string;
  onChange: (value: string) => void;
  services: Service[];
  optional?: boolean;
}) {
  const { t } = useI18n();
  return (
    <Field label={t('Servicio')}>
      <select
        className={selectCls}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{optional ? t('Todos los servicios') : t('Selecciona…')}</option>
        {services
          .filter((service) => service.kind === 'standard')
          .map((service) => (
            <option key={service.id} value={service.id}>
              {service.name}
            </option>
          ))}
      </select>
    </Field>
  );
}

function FormActions({
  onCancel,
  onSave,
  pending,
  valid,
}: {
  onCancel: () => void;
  onSave: () => void;
  pending: boolean;
  valid: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button variant="outline" onClick={onCancel}>
        {t('Cancelar')}
      </Button>
      <Button disabled={!valid || pending} onClick={onSave}>
        {pending ? t('Guardando…') : t('Crear')}
      </Button>
    </div>
  );
}

function ItemCard({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-card border border-hairline bg-surface p-3',
        !active && 'opacity-60',
      )}
    >
      {children}
    </div>
  );
}

function MiniToggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      className={cn(
        'relative h-7 w-12 shrink-0 rounded-full transition-colors',
        on ? 'bg-lime' : 'bg-hairline',
      )}
    >
      <span
        className={cn(
          'absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform',
          on ? 'translate-x-5' : 'translate-x-0',
        )}
      />
    </button>
  );
}

function DeleteButton({ onClick }: { onClick: () => void }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={() => window.confirm(t('¿Eliminar definitivamente?')) && onClick()}
      aria-label={t('Eliminar')}
      className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-coral/10 hover:text-coral"
    >
      <Trash2 className="size-4" />
    </button>
  );
}

function SettingToggle({
  label,
  on,
  onClick,
}: {
  label: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-card border border-hairline bg-surface p-3">
      <p className="text-[15px] font-medium">{label}</p>
      <MiniToggle on={on} onClick={onClick} />
    </div>
  );
}

function ListEmpty({ loading, empty, text }: { loading: boolean; empty: boolean; text: string }) {
  if (loading) return <PageLoader />;
  if (!empty) return null;
  return (
    <p className="rounded-card border border-dashed border-hairline p-6 text-center text-sm text-muted">
      {text}
    </p>
  );
}
