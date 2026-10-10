import type { PlanSummary } from '@korttes/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowUpRight, LockKeyhole } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import { SettingsHeader } from './settings-header';

export function usePlan(month?: string) {
  return useQuery({
    queryKey: ['salon-plan', month ?? 'current'],
    queryFn: () => adminApi<PlanSummary>(`/plan${month ? `?month=${month}` : ''}`),
    staleTime: 10_000,
    refetchInterval: 60_000,
  });
}

export function PlanUsage({ month, compact = false }: { month?: string; compact?: boolean }) {
  const { t } = useI18n();
  const query = usePlan(month);
  const p = query.data;
  if (!p || p.plan === 'pro') return null;
  const monthLabel = new Intl.DateTimeFormat(currentLocale(), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${p.month}-01T12:00:00Z`));
  return (
    <section
      aria-label={t('Uso del plan Gratis')}
      className={`min-w-0 rounded-card border border-hairline bg-surface ${compact ? 'px-3 py-2' : 'p-4'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>
          <strong>{t('Gratis')}</strong> · {p.used}/{p.limit} {t('citas')} · {monthLabel}
        </span>
        <Link
          to="/activate"
          className="inline-flex min-h-11 items-center gap-1 font-semibold underline underline-offset-4"
        >
          {t('Pasar a Pro')}
          <ArrowUpRight className="size-4" />
        </Link>
      </div>
      {!compact && (
        <progress
          className="h-1.5 w-full accent-ink"
          max={p.limit ?? 30}
          value={Math.min(p.used, p.limit ?? 30)}
          aria-label={t('Citas del mes')}
        />
      )}
      {p.warning !== 'none' && (
        <p className="mt-1 text-xs text-muted">
          {t(
            p.warning === 'limit_reached'
              ? 'Has alcanzado el límite de este mes. Puedes gestionar tus citas existentes o pasar a Pro para crear más.'
              : 'Te estás acercando a las 30 citas de este mes. Pro no tiene límite de citas.',
          )}
        </p>
      )}
    </section>
  );
}

export function ProUpsell({ title = 'Una herramienta de Korttes Pro' }: { title?: string }) {
  const { t } = useI18n();
  return (
    <main className="safe-top min-w-0 px-5 pb-8">
      <SettingsHeader title={t(title)} />
      <section className="rounded-card bg-ink p-6 text-paper">
        <LockKeyhole className="mb-5 size-7 text-lime" />
        <p className="font-display text-2xl font-bold">{t('Haz crecer tu negocio con Pro')}</p>
        <p className="mt-3 text-sm text-paper/80">
          {t(
            'Equipo, citas ilimitadas, CRM completo, estadísticas avanzadas y fidelización por 16,99 €/mes.',
          )}
        </p>
        <Link
          to="/activate"
          className="mt-6 flex min-h-12 items-center justify-center rounded-full bg-lime px-4 font-semibold text-ink"
        >
          {t('Pasar a Pro')}
        </Link>
        <p className="mt-4 text-xs text-paper/70">
          {t('Tu plan Gratis sigue disponible. No perderás tus datos al cambiar de plan.')}
        </p>
      </section>
    </main>
  );
}

function LoadError({ retry }: { retry: () => void }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="p-5">
      <p className="mb-3">
        {t('No se han podido cargar los datos. Comprueba tu conexión y vuelve a intentarlo.')}
      </p>
      <Button variant="outline" onClick={retry}>
        {t('Reintentar')}
      </Button>
    </div>
  );
}

/** Do not mount advanced screens on Free: their queries must not run behind an overlay. */
export function PlanContent({ pathname, children }: { pathname: string; children: ReactNode }) {
  const query = usePlan();
  if (query.isPending) return <PageLoader />;
  if (query.isError) return <LoadError retry={() => query.refetch()} />;
  if (query.data.plan === 'pro') return children;
  const path = pathname.replace(/\/$/, '');
  if (path === '/panel/stats') return <BasicStats />;
  if (path === '/panel/clients') return <BasicClients />;
  if (/^\/panel\/clients\/[^/]+$/.test(path))
    return <BasicClientDetail id={path.split('/').at(-1) ?? ''} />;
  if (path === '/panel/settings/protection') return <BasicProtection />;
  if (path === '/panel/settings/stylists') return <BasicProfessional />;
  if (/^\/panel\/settings\/(loyalty|operations|reviews|rebook)(\/|$)/.test(path))
    return <ProUpsell />;
  return children;
}

function BasicStats() {
  const { t } = useI18n();
  const query = useQuery({
    queryKey: ['basic-stats'],
    queryFn: () => adminApi<PlanSummary & { counts: Record<string, number> }>('/basic-stats'),
  });
  return (
    <main className="safe-top px-5 pb-8">
      <SettingsHeader title={t('Resumen')} back="/panel" />
      <PlanUsage />
      {query.isPending ? (
        <PageLoader />
      ) : query.isError ? (
        <LoadError retry={() => query.refetch()} />
      ) : (
        <div className="mt-5 grid grid-cols-2 gap-3">
          {[
            ['confirmed', 'Agendadas'],
            ['completed', 'Realizadas'],
            ['cancelled', 'Canceladas'],
            ['no_show', 'Ausencias'],
          ].map(([key = '', label = '']) => (
            <section key={key} className="rounded-card border border-hairline bg-surface p-4">
              <p className="text-sm text-muted">{t(label)}</p>
              <p className="mt-2 font-display text-3xl font-bold">{query.data.counts[key] ?? 0}</p>
            </section>
          ))}
        </div>
      )}
      <p className="mt-5 text-sm text-muted">
        {t(
          'Resultados del mes actual. Los informes de ingresos, equipo y evolución están disponibles en Pro.',
        )}
      </p>
      <UpgradeLink />
    </main>
  );
}

function UpgradeLink() {
  const { t } = useI18n();
  return (
    <Link
      to="/activate"
      className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4"
    >
      {t('Descubrir Korttes Pro')}
      <ArrowUpRight className="size-4" />
    </Link>
  );
}

type BasicClient = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  visits?: number;
  noShows?: number;
};

function BasicClients() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const query = useQuery({
    queryKey: ['basic-clients', search],
    queryFn: () =>
      adminApi<{ clients: BasicClient[] }>(`/crm/clients?q=${encodeURIComponent(search)}`),
  });
  const add = useMutation({
    mutationFn: () =>
      adminApi('/crm/clients', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), phone: phone.trim() || null }),
      }),
    onSuccess: () => {
      setName('');
      setPhone('');
      qc.invalidateQueries({ queryKey: ['basic-clients'] });
      toast.success(tx('Cliente añadido'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  return (
    <main className="safe-top min-w-0 px-5 pb-8">
      <SettingsHeader title={t('Clientes')} back="/panel" />
      <Field
        label={t('Buscar clientes')}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <details className="my-4 rounded-card border border-hairline bg-surface p-4">
        <summary className="cursor-pointer font-semibold">{t('Añadir cliente')}</summary>
        <form
          className="mt-4 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate();
          }}
        >
          <Field
            label={t('Nombre')}
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Field
            label={t('Teléfono')}
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Button type="submit" disabled={add.isPending}>
            {t('Guardar')}
          </Button>
        </form>
      </details>
      {query.isPending ? (
        <PageLoader />
      ) : query.isError ? (
        <LoadError retry={() => query.refetch()} />
      ) : query.data.clients.length ? (
        <div className="divide-y divide-hairline rounded-card border border-hairline bg-surface">
          {query.data.clients.map((client) => (
            <Link
              key={client.id}
              to="/panel/clients/$id"
              params={{ id: client.id }}
              className="block min-w-0 p-4"
            >
              <p className="break-words font-semibold">{client.name}</p>
              <p className="break-words text-sm text-muted">
                {client.phone ?? client.email ?? t('Sin datos de contacto')}
              </p>
            </Link>
          ))}
        </div>
      ) : (
        <p className="py-6 text-sm text-muted">
          {t('Todavía no hay clientes. Se añadirán al crear reservas o puedes añadirlos aquí.')}
        </p>
      )}
      <UpgradeLink />
    </main>
  );
}

function BasicClientDetail({ id }: { id: string }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: '', phone: '', email: '' });
  const query = useQuery({
    queryKey: ['basic-client', id],
    queryFn: () =>
      adminApi<{
        client: BasicClient;
        history: Array<{
          id: string;
          startsAt: string;
          status: string;
          serviceName: string;
          stylistName: string;
        }>;
      }>(`/crm/clients/${id}`),
  });
  useEffect(() => {
    if (query.data)
      setForm({
        name: query.data.client.name,
        phone: query.data.client.phone ?? '',
        email: query.data.client.email ?? '',
      });
  }, [query.data]);
  const save = useMutation({
    mutationFn: () =>
      adminApi(`/crm/clients/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone.trim() || null,
          email: form.email.trim() || null,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['basic-client', id] });
      qc.invalidateQueries({ queryKey: ['basic-clients'] });
      toast.success(tx('Cambios guardados'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  if (query.isPending) return <PageLoader />;
  if (query.isError) return <LoadError retry={() => query.refetch()} />;
  return (
    <main className="safe-top min-w-0 px-5 pb-8">
      <SettingsHeader title={t('Cliente')} back="/panel/clients" />
      <h2 className="break-words font-display text-2xl font-bold">{query.data.client.name}</h2>
      <p className="my-2 break-words text-sm text-muted">
        {query.data.client.phone} {query.data.client.email}
      </p>
      <details className="my-4 rounded-card border border-hairline bg-surface p-4">
        <summary className="cursor-pointer font-semibold">{t('Editar cliente')}</summary>
        <form
          className="mt-4 flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <Field
            label={t('Nombre')}
            required
            maxLength={80}
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
          <Field
            label={t('Teléfono')}
            type="tel"
            maxLength={32}
            value={form.phone}
            onChange={(event) => setForm({ ...form, phone: event.target.value })}
          />
          <Field
            label={t('Correo electrónico')}
            type="email"
            maxLength={160}
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
          />
          <Button type="submit" disabled={save.isPending}>
            {t('Guardar')}
          </Button>
        </form>
      </details>
      <h3 className="mb-3 mt-6 font-semibold">{t('Historial de citas')}</h3>
      <div className="divide-y divide-hairline rounded-card border border-hairline bg-surface">
        {query.data.history.map((booking) => (
          <div key={booking.id} className="p-4">
            <p className="break-words font-medium">{booking.serviceName}</p>
            <p className="text-sm text-muted">
              {new Date(booking.startsAt).toLocaleString(currentLocale())}
            </p>
            <p className="text-xs text-muted">
              {booking.stylistName} ·{' '}
              {t(
                (
                  {
                    confirmed: 'Agendada',
                    cancelled: 'Cancelada',
                    completed: 'Realizada',
                    no_show: 'Ausencia',
                  } as Record<string, string>
                )[booking.status] ?? booking.status,
              )}
            </p>
          </div>
        ))}
        {!query.data.history.length && (
          <p className="p-4 text-sm text-muted">{t('Sin citas todavía')}</p>
        )}
      </div>
      <UpgradeLink />
    </main>
  );
}

function BasicProtection() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [max, setMax] = useState('3');
  const [message, setMessage] = useState('');
  const query = useQuery({
    queryKey: ['protection'],
    queryFn: () =>
      adminApi<{ maxNoShows: number | null; sanctionMessage: string | null }>('/protection'),
  });
  const blocks = useQuery({
    queryKey: ['client-blocks'],
    queryFn: () =>
      adminApi<{ blocks: Array<{ salonClientId: string; name: string }> }>('/client-blocks'),
  });
  useEffect(() => {
    if (query.data) {
      setMax(String(query.data.maxNoShows ?? 3));
      setMessage(query.data.sanctionMessage ?? '');
    }
  }, [query.data]);
  const save = useMutation({
    mutationFn: () =>
      adminApi('/basic-protection', {
        method: 'PATCH',
        body: JSON.stringify({ maxNoShows: Number(max), sanctionMessage: message.trim() || null }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['protection'] });
      toast.success(tx('Cambios guardados'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  const unblock = useMutation({
    mutationFn: (id: string) => adminApi(`/client-blocks/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['client-blocks'] }),
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  return (
    <main className="safe-top px-5 pb-8">
      <SettingsHeader title={t('Protección')} />
      {query.isPending ? (
        <PageLoader />
      ) : query.isError ? (
        <LoadError retry={() => query.refetch()} />
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Field
            label={t('Máximo de ausencias')}
            hint={t('Después de estas ausencias, el cliente no podrá reservar online.')}
            type="number"
            min={1}
            max={10}
            required
            value={max}
            onChange={(e) => setMax(e.target.value)}
          />
          <Field
            label={t('Mensaje para clientes bloqueados')}
            maxLength={500}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
          <Button type="submit" disabled={save.isPending}>
            {t('Guardar')}
          </Button>
        </form>
      )}
      <h2 className="mb-2 mt-6 font-semibold">{t('Clientes bloqueados')}</h2>
      {blocks.isError ? (
        <LoadError retry={() => blocks.refetch()} />
      ) : (
        blocks.data?.blocks.map((block) => (
          <div
            key={block.salonClientId}
            className="flex min-w-0 items-center gap-3 border-b border-hairline py-3"
          >
            <span className="min-w-0 flex-1 break-words">{block.name}</span>
            <Button
              size="sm"
              variant="outline"
              disabled={unblock.isPending}
              onClick={() => unblock.mutate(block.salonClientId)}
            >
              {t('Desbloquear')}
            </Button>
          </div>
        ))
      )}
      <p className="mt-5 text-sm text-muted">
        {t(
          'Las reglas de confirmación, restricciones personalizadas y controles avanzados están disponibles en Pro.',
        )}
      </p>
      <UpgradeLink />
    </main>
  );
}

function BasicProfessional() {
  const { t } = useI18n();
  const plan = usePlan();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const selected = plan.data?.professionals.find((p) => p.id === plan.data.freeStylistId);
  useEffect(() => {
    setName(selected?.name ?? '');
  }, [selected?.name]);
  const save = useMutation({
    mutationFn: () =>
      adminApi(selected ? `/stylists/${selected.id}` : '/stylists', {
        method: selected ? 'PATCH' : 'POST',
        body: JSON.stringify({ name: name.trim() }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['salon-plan'] });
      qc.invalidateQueries({ queryKey: ['stylists'] });
      toast.success(tx('Cambios guardados'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  const choose = useMutation({
    mutationFn: (stylistId: string) =>
      adminApi('/plan/professional', { method: 'PUT', body: JSON.stringify({ stylistId }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['salon-plan'] });
      qc.invalidateQueries({ queryKey: ['booking-availability'] });
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  return (
    <main className="safe-top min-w-0 px-5 pb-8">
      <SettingsHeader title={t('Profesional')} />
      <p className="mb-5 text-sm text-muted">
        {t(
          'Gratis incluye un profesional para nuevas reservas. Tu equipo y sus citas anteriores se conservan al cambiar de plan.',
        )}
      </p>
      {(plan.data?.professionals.length ?? 0) > 1 && (
        <Field label={t('Profesional disponible para reservar')}>
          <select
            aria-label={t('Profesional disponible para reservar')}
            className="h-12 w-full min-w-0 rounded-chip border border-hairline bg-surface px-3"
            value={plan.data?.freeStylistId ?? ''}
            disabled={choose.isPending}
            onChange={(e) => choose.mutate(e.target.value)}
          >
            {plan.data?.professionals.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <form
        className="mt-4 flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <Input
          aria-label={t('Nombre del profesional')}
          placeholder={t('Nombre del profesional')}
          required
          minLength={2}
          maxLength={100}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" disabled={save.isPending}>
          {t(selected ? 'Guardar' : 'Añadir profesional')}
        </Button>
      </form>
      {selected && (
        <Link
          to="/panel/settings/stylist-hours/$id"
          params={{ id: selected.id }}
          className="mt-4 flex min-h-11 items-center font-semibold underline"
        >
          {t('Horario del profesional')}
        </Link>
      )}
      <UpgradeLink />
    </main>
  );
}
