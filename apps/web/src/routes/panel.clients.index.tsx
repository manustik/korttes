import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Cake, ChevronRight, Plus, Search, UserPlus, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { eur } from '@/components/superadmin/ui';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import { cn } from '@/lib/utils';

type Segment =
  | 'all'
  | 'new'
  | 'regular'
  | 'vip'
  | 'inactive'
  | 'risk'
  | 'birthday_soon'
  | 'blocked';
interface ClientRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  birthday: string | null;
  source: 'online' | 'phone' | 'walk_in' | 'manual' | 'import';
  visits: number;
  noShows: number;
  cancelled: number;
  spentCents: number;
  lastVisit: string | null;
  nextBooking: string | null;
  segments: string[];
}

export const Route = createFileRoute('/panel/clients/')({ component: ClientsPage });

const SEGMENTS: { value: Segment; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'vip', label: 'VIP' },
  { value: 'inactive', label: 'A recuperar' },
  { value: 'risk', label: 'Riesgo' },
  { value: 'birthday_soon', label: 'Cumpleaños' },
  { value: 'blocked', label: 'Bloqueados' },
];

function ClientsPage() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [q, setQ] = useState('');
  const [segment, setSegment] = useState<Segment>('all');
  const [adding, setAdding] = useState(false);
  const query = useQuery({
    queryKey: ['crm-clients', q, segment],
    queryFn: () =>
      adminApi<{ clients: ClientRow[] }>(
        `/crm/clients?${new URLSearchParams({
          segment,
          ...(q.trim() ? { q: q.trim() } : {}),
        })}`,
      ),
  });
  const clients = query.data?.clients ?? [];

  return (
    <main className="safe-top px-5">
      <header className="flex items-center justify-between py-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">{t('Clientes')}</h1>
          <p className="text-sm text-muted">
            {t('Historial, fidelidad y seguimiento en un solo lugar')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="flex size-11 items-center justify-center rounded-full bg-lime text-ink"
          aria-label={t('Añadir cliente')}
        >
          <Plus className="size-5" />
        </button>
      </header>

      <div className="flex items-center gap-2 rounded-full border border-hairline bg-surface px-3">
        <Search className="size-4 shrink-0 text-muted" />
        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder={t('Buscar por nombre, teléfono o email')}
          className="h-11 min-w-0 flex-1 bg-transparent text-[16px] outline-none"
        />
      </div>

      <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1">
        {SEGMENTS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setSegment(item.value)}
            className={cn(
              'shrink-0 rounded-full border px-4 py-2 text-sm font-semibold',
              segment === item.value
                ? 'border-ink bg-ink text-paper'
                : 'border-hairline bg-surface text-muted',
            )}
          >
            {t(item.label)}
          </button>
        ))}
      </div>

      <section className="mt-4 flex flex-col gap-2 pb-4">
        {query.isLoading ? (
          <PageLoader />
        ) : clients.length === 0 ? (
          <div className="rounded-card border border-dashed border-hairline py-14 text-center">
            <UserPlus className="mx-auto size-7 text-muted" />
            <p className="mt-2 text-[15px] font-semibold">
              {t('No hay clientes en este segmento')}
            </p>
            <p className="mt-1 text-sm text-muted">
              {t('También puedes añadir clientes sin una reserva previa.')}
            </p>
          </div>
        ) : (
          clients.map((client) => (
            <Link
              key={client.id}
              to="/panel/clients/$id"
              params={{ id: client.id }}
              className="flex items-center gap-3 rounded-card border border-hairline bg-surface p-4 transition-colors hover:bg-paper-soft"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lime/15 font-display font-bold">
                {client.name.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-[15px] font-semibold">{client.name}</span>
                  {client.segments.includes('vip') ? (
                    <span className="rounded-full bg-lime px-2 py-0.5 text-[10px] font-bold">
                      VIP
                    </span>
                  ) : null}
                  {client.segments.includes('birthday_soon') ? (
                    <Cake className="size-3.5 text-coral" />
                  ) : null}
                </span>
                <span className="mt-0.5 block truncate text-sm text-muted">
                  {client.visits} {t('visitas')} · {eur(client.spentCents)}
                  {client.lastVisit
                    ? ` · ${new Intl.DateTimeFormat(currentLocale(), { day: 'numeric', month: 'short' }).format(new Date(client.lastVisit))}`
                    : ''}
                </span>
              </span>
              {client.segments.includes('blocked') ? (
                <span className="rounded-full bg-coral-soft px-2 py-0.5 text-xs font-semibold text-coral">
                  {t('Bloqueado')}
                </span>
              ) : client.noShows > 0 ? (
                <span className="rounded-full bg-coral-soft px-2 py-0.5 text-xs font-semibold text-coral">
                  {client.noShows} {t('ausencias')}
                </span>
              ) : null}
              <ChevronRight className="size-4 shrink-0 text-muted" />
            </Link>
          ))
        )}
      </section>

      {adding ? (
        <NewClientSheet
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            queryClient.invalidateQueries({ queryKey: ['crm-clients'] });
          }}
        />
      ) : null}
    </main>
  );
}

function NewClientSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [birthday, setBirthday] = useState('');
  const mutation = useMutation({
    mutationFn: () =>
      adminApi('/crm/clients', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim() || null,
          email: email.trim() || null,
          birthday: birthday || null,
        }),
      }),
    onSuccess: () => {
      toast.success(tx('Cliente añadido'));
      onSaved();
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    if (name.trim()) mutation.mutate();
  }
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-ink/45 backdrop-blur-sm">
      <form
        onSubmit={submit}
        className="safe-bottom w-full rounded-t-[28px] bg-paper px-5 pt-4 pb-5 md:mx-auto md:max-w-md"
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold">{t('Nuevo cliente')}</h2>
            <p className="text-sm text-muted">{t('No necesita tener una cuenta de Korttes.')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Cerrar')}
            className="flex size-10 items-center justify-center rounded-full bg-surface"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="space-y-3">
          <Field label={t('Nombre')}>
            <Input value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label={t('Teléfono')}>
            <Input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
          </Field>
          <Field label={t('Email')}>
            <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </Field>
          <Field label={t('Cumpleaños')}>
            <Input
              type="date"
              value={birthday}
              onChange={(event) => setBirthday(event.target.value)}
            />
          </Field>
          <Button type="submit" className="w-full" disabled={!name.trim() || mutation.isPending}>
            {t('Añadir cliente')}
          </Button>
        </div>
      </form>
    </div>
  );
}
