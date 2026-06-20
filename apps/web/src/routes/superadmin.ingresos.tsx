import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { eur, Table, Td, Th } from '@/components/superadmin/ui';
import { PageLoader } from '@/components/ui/spinner';
import { superadminApi } from '@/lib/api';

interface PaymentRow {
  id: string;
  salonId: string;
  salonName: string;
  order: string;
  amountCents: number;
  currency: string;
  status: string;
  kind: string;
  createdAt: string;
  paidAt: string | null;
}
interface PaymentList {
  total: number;
  page: number;
  pageSize: number;
  payments: PaymentRow[];
}

export const Route = createFileRoute('/superadmin/ingresos')({
  component: IngresosPage,
});

function IngresosPage() {
  const [page, setPage] = useState(1);
  const pageSize = 30;
  const query = useQuery({
    queryKey: ['sa-payments', page],
    queryFn: () => superadminApi<PaymentList>(`/payments?page=${page}&pageSize=${pageSize}`),
    placeholderData: keepPreviousData,
  });
  const data = query.data;
  const fmt = (s: string) =>
    new Date(s).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });

  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-3xl font-bold tracking-tight">Ingresos</h1>
      {!data ? (
        <PageLoader />
      ) : (
        <>
          <Table>
            <thead>
              <tr>
                <Th>Fecha</Th>
                <Th>Salón</Th>
                <Th>Tipo</Th>
                <Th className="text-right">Importe</Th>
                <Th>Estado</Th>
              </tr>
            </thead>
            <tbody>
              {data.payments.map((p) => (
                <tr key={p.id}>
                  <Td className="text-muted">{fmt(p.createdAt)}</Td>
                  <Td>{p.salonName}</Td>
                  <Td>{p.kind === 'initial' ? 'Alta' : 'Recurrente'}</Td>
                  <Td className="text-right tabular-nums">{eur(p.amountCents)}</Td>
                  <Td>{p.status}</Td>
                </tr>
              ))}
              {data.payments.length === 0 ? (
                <tr>
                  <Td className="text-muted">Sin pagos</Td>
                </tr>
              ) : null}
            </tbody>
          </Table>
          <div className="flex items-center justify-between text-sm text-muted">
            <span>{data.total} pagos</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-chip border border-hairline px-3 py-1.5 disabled:opacity-40"
              >
                Anterior
              </button>
              <span>Página {page}</span>
              <button
                type="button"
                disabled={page * pageSize >= data.total}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-chip border border-hairline px-3 py-1.5 disabled:opacity-40"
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
