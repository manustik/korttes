import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { eur, Table, Td, Th } from '@/components/superadmin/ui';
import { PageLoader } from '@/components/ui/spinner';
import { superadminApi } from '@/lib/api';

interface SmsData {
  recent: {
    id: string;
    salonName: string;
    to: string;
    kind: string;
    status: string;
    segments: number;
    createdAt: string;
  }[];
  perSalon: {
    salonId: string;
    salonName: string;
    sent: number;
    failed: number;
    disabled: number;
    totalSegments: number;
    estCostCents: number;
  }[];
}

export const Route = createFileRoute('/superadmin/sms')({
  component: SmsPage,
});

function SmsPage() {
  const query = useQuery({ queryKey: ['sa-sms'], queryFn: () => superadminApi<SmsData>('/sms') });
  if (query.isLoading || !query.data) return <PageLoader />;
  const { recent, perSalon } = query.data;
  const fmt = (s: string) =>
    new Date(s).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-bold tracking-tight">SMS</h1>

      <div>
        <p className="mb-2 text-sm font-semibold text-ink">Por salón</p>
        <Table>
          <thead>
            <tr>
              <Th>Salón</Th>
              <Th className="text-right">Enviados</Th>
              <Th className="text-right">Fallidos</Th>
              <Th className="text-right">Desactiv.</Th>
              <Th className="text-right">Segmentos</Th>
              <Th className="text-right">Coste est.</Th>
            </tr>
          </thead>
          <tbody>
            {perSalon.map((r) => (
              <tr key={r.salonId}>
                <Td>{r.salonName}</Td>
                <Td className="text-right tabular-nums">{r.sent}</Td>
                <Td className="text-right tabular-nums">{r.failed}</Td>
                <Td className="text-right tabular-nums text-muted">{r.disabled}</Td>
                <Td className="text-right tabular-nums">{r.totalSegments}</Td>
                <Td className="text-right tabular-nums">{eur(r.estCostCents)}</Td>
              </tr>
            ))}
            {perSalon.length === 0 ? (
              <tr>
                <Td className="text-muted">Aún no se ha enviado ningún SMS</Td>
              </tr>
            ) : null}
          </tbody>
        </Table>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold text-ink">Últimos envíos</p>
        <Table>
          <thead>
            <tr>
              <Th>Fecha</Th>
              <Th>Salón</Th>
              <Th>Destino</Th>
              <Th>Tipo</Th>
              <Th>Estado</Th>
              <Th className="text-right">Seg.</Th>
            </tr>
          </thead>
          <tbody>
            {recent.map((r) => (
              <tr key={r.id}>
                <Td className="text-muted">{fmt(r.createdAt)}</Td>
                <Td>{r.salonName}</Td>
                <Td className="tabular-nums">{r.to}</Td>
                <Td>{r.kind}</Td>
                <Td>{r.status}</Td>
                <Td className="text-right tabular-nums">{r.segments}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
    </div>
  );
}
