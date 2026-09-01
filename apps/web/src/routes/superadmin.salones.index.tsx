import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import {
  DataPair,
  MobileDataCard,
  MobileList,
  SubscriptionBadge,
  Table,
  Td,
  Th,
} from '@/components/superadmin/ui';
import { PageLoader } from '@/components/ui/spinner';
import { superadminApi } from '@/lib/api';
import { cn } from '@/lib/utils';

interface SalonRow {
  id: string;
  name: string;
  slug: string;
  subscriptionStatus: string;
  currentPeriodEnd: string | null;
  createdAt: string;
  bookingsCount: number;
}
interface SalonList {
  total: number;
  page: number;
  pageSize: number;
  salons: SalonRow[];
}

export const Route = createFileRoute('/superadmin/salones/')({
  component: SalonesPage,
});

const STATUSES = [
  ['', 'Todos'],
  ['active', 'Activas'],
  ['past_due', 'Impagadas'],
  ['canceled', 'Canceladas'],
  ['none', 'Sin suscr.'],
] as const;

function SalonesPage() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const query = useQuery({
    queryKey: ['sa-salons', q, status, page],
    queryFn: () =>
      superadminApi<SalonList>(
        `/salons?page=${page}&pageSize=${pageSize}&q=${encodeURIComponent(q)}${status ? `&status=${status}` : ''}`,
      ),
    placeholderData: keepPreviousData,
  });

  const data = query.data;
  const fmtDate = (s: string) => new Date(s).toLocaleDateString('es-ES');

  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Salones</h1>

      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Buscar por nombre o slug…"
          className="h-11 w-full rounded-chip border border-hairline bg-surface px-3 text-sm outline-none focus:border-ink sm:h-10 sm:w-72"
        />
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0">
          {STATUSES.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setStatus(value);
                setPage(1);
              }}
              className={cn(
                'min-h-10 shrink-0 rounded-chip border px-3 py-1.5 text-sm font-medium',
                status === value
                  ? 'border-ink bg-ink text-surface'
                  : 'border-hairline text-muted hover:text-ink',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {!data ? (
        <PageLoader />
      ) : (
        <>
          <MobileList>
            {data.salons.map((s) => (
              <MobileDataCard key={s.id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      to="/superadmin/salones/$id"
                      params={{ id: s.id }}
                      className="block truncate font-display text-lg font-bold text-ink"
                    >
                      {s.name}
                    </Link>
                    <p className="mt-0.5 truncate text-xs text-muted">/{s.slug}</p>
                  </div>
                  <SubscriptionBadge status={s.subscriptionStatus} />
                </div>
                <div className="mt-4 grid grid-cols-3 gap-3 border-t border-hairline pt-3">
                  <DataPair label="Reservas" value={s.bookingsCount} />
                  <DataPair label="Alta" value={fmtDate(s.createdAt)} />
                  <DataPair
                    label="Renueva"
                    value={s.currentPeriodEnd ? fmtDate(s.currentPeriodEnd) : '—'}
                  />
                </div>
              </MobileDataCard>
            ))}
            {data.salons.length === 0 ? (
              <MobileDataCard className="text-sm text-muted">Sin resultados</MobileDataCard>
            ) : null}
          </MobileList>

          <div className="hidden md:block">
            <Table>
              <thead>
                <tr>
                  <Th>Salón</Th>
                  <Th>Estado</Th>
                  <Th className="text-right">Reservas</Th>
                  <Th>Alta</Th>
                  <Th>Renueva</Th>
                </tr>
              </thead>
              <tbody>
                {data.salons.map((s) => (
                  <tr key={s.id} className="hover:bg-paper-soft">
                    <Td>
                      <Link
                        to="/superadmin/salones/$id"
                        params={{ id: s.id }}
                        className="font-medium text-ink hover:underline"
                      >
                        {s.name}
                      </Link>
                      <span className="ml-2 text-xs text-muted">/{s.slug}</span>
                    </Td>
                    <Td>
                      <SubscriptionBadge status={s.subscriptionStatus} />
                    </Td>
                    <Td className="text-right tabular-nums">{s.bookingsCount}</Td>
                    <Td className="text-muted">{fmtDate(s.createdAt)}</Td>
                    <Td className="text-muted">
                      {s.currentPeriodEnd ? fmtDate(s.currentPeriodEnd) : '—'}
                    </Td>
                  </tr>
                ))}
                {data.salons.length === 0 ? (
                  <tr>
                    <Td className="text-muted">Sin resultados</Td>
                  </tr>
                ) : null}
              </tbody>
            </Table>
          </div>

          <div className="flex flex-col gap-3 text-sm text-muted min-[390px]:flex-row min-[390px]:items-center min-[390px]:justify-between">
            <span>{data.total} salones</span>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="min-h-11 rounded-chip border border-hairline px-3 py-1.5 disabled:opacity-40"
              >
                Anterior
              </button>
              <span>Página {page}</span>
              <button
                type="button"
                disabled={page * pageSize >= data.total}
                onClick={() => setPage((p) => p + 1)}
                className="min-h-11 rounded-chip border border-hairline px-3 py-1.5 disabled:opacity-40"
              >
                Siguiente
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
