import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { Card, eur, Table, Td, Th } from '@/components/superadmin/ui';
import { Button } from '@/components/ui/button';
import { ApiError, superadminApi } from '@/lib/api';

interface DiscountCode {
  id: string;
  code: string;
  kind: 'percent' | 'fixed';
  value: number;
  durationMonths: number | null;
  maxRedemptions: number | null;
  timesRedeemed: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export const Route = createFileRoute('/superadmin/descuentos')({
  component: DescuentosPage,
});

function DescuentosPage() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['sa-discounts'],
    queryFn: () => superadminApi<{ codes: DiscountCode[] }>('/discount-codes'),
  });

  const [code, setCode] = useState('');
  const [kind, setKind] = useState<'percent' | 'fixed'>('percent');
  const [value, setValue] = useState('');
  const [durationMonths, setDurationMonths] = useState('');
  const [maxRedemptions, setMaxRedemptions] = useState('');

  const create = useMutation({
    mutationFn: () =>
      superadminApi('/discount-codes', {
        method: 'POST',
        body: JSON.stringify({
          code: code.trim(),
          kind,
          value:
            kind === 'percent' ? Number(value) : Math.round(Number(value.replace(',', '.')) * 100),
          durationMonths: durationMonths ? Number(durationMonths) : null,
          maxRedemptions: maxRedemptions ? Number(maxRedemptions) : null,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sa-discounts'] });
      setCode('');
      setValue('');
      setDurationMonths('');
      setMaxRedemptions('');
      toast.success('Código creado');
    },
    onError: (err) =>
      toast.error(
        err instanceof ApiError && err.message === 'code_taken'
          ? 'Código ya existe'
          : 'No se pudo crear',
      ),
  });

  const toggle = useMutation({
    mutationFn: (c: DiscountCode) =>
      superadminApi(`/discount-codes/${c.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !c.isActive }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['sa-discounts'] }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => superadminApi(`/discount-codes/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sa-discounts'] });
      toast.success('Código eliminado');
    },
    onError: () => toast.error('No se pudo eliminar'),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (code.trim().length >= 3 && value) create.mutate();
  }

  const codes = query.data?.codes ?? [];
  const inputCls =
    'h-10 rounded-chip border border-hairline bg-surface px-3 text-sm outline-none focus:border-ink';

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-bold tracking-tight">Descuentos</h1>

      <Card>
        <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
          <Labeled label="Código">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="LANZAMIENTO50"
              className={`${inputCls} w-44`}
            />
          </Labeled>
          <Labeled label="Tipo">
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as 'percent' | 'fixed')}
              className={inputCls}
            >
              <option value="percent">% descuento</option>
              <option value="fixed">€ fijo</option>
            </select>
          </Labeled>
          <Labeled label={kind === 'percent' ? 'Valor (%)' : 'Valor (€)'}>
            <input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              inputMode="decimal"
              className={`${inputCls} w-28`}
            />
          </Labeled>
          <Labeled label="Meses (∞ vacío)">
            <input
              value={durationMonths}
              onChange={(e) => setDurationMonths(e.target.value)}
              inputMode="numeric"
              className={`${inputCls} w-28`}
            />
          </Labeled>
          <Labeled label="Máx. usos">
            <input
              value={maxRedemptions}
              onChange={(e) => setMaxRedemptions(e.target.value)}
              inputMode="numeric"
              className={`${inputCls} w-28`}
            />
          </Labeled>
          <Button type="submit" disabled={create.isPending || code.trim().length < 3 || !value}>
            Crear código
          </Button>
        </form>
        <p className="mt-3 text-xs text-muted">
          Cada código se puede canjear una sola vez por cuenta. “Máx. usos” limita los canjes
          globales; déjalo vacío para que sea ilimitado.
        </p>
      </Card>

      <Table>
        <thead>
          <tr>
            <Th>Código</Th>
            <Th>Descuento</Th>
            <Th>Duración</Th>
            <Th className="text-right">Usos globales</Th>
            <Th>Estado</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {codes.map((c) => (
            <tr key={c.id}>
              <Td className="font-medium">{c.code}</Td>
              <Td>{c.kind === 'percent' ? `-${c.value}%` : `-${eur(c.value)}`}</Td>
              <Td className="text-muted">
                {c.durationMonths == null
                  ? 'Para siempre'
                  : c.durationMonths === 1
                    ? 'Primer cobro'
                    : `${c.durationMonths} cobros`}
              </Td>
              <Td className="text-right tabular-nums">
                {c.timesRedeemed}
                {c.maxRedemptions != null ? ` / ${c.maxRedemptions}` : ''}
              </Td>
              <Td>
                {c.isActive ? (
                  <span className="text-ink">Activo</span>
                ) : (
                  <span className="text-muted">Inactivo</span>
                )}
              </Td>
              <Td>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => toggle.mutate(c)}
                    className="rounded-chip border border-hairline px-2.5 py-1 text-xs font-medium text-muted hover:text-ink"
                  >
                    {c.isActive ? 'Desactivar' : 'Activar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const used = c.timesRedeemed > 0;
                      if (
                        window.confirm(
                          used
                            ? `${c.code} se ha usado ${c.timesRedeemed} vez/veces. Si lo eliminas, los salones que lo tengan aplicado volverán al precio normal en su próximo cobro. ¿Eliminar?`
                            : `¿Eliminar el código ${c.code}?`,
                        )
                      )
                        remove.mutate(c.id);
                    }}
                    className="rounded-chip border border-hairline px-2.5 py-1 text-xs font-medium text-coral hover:bg-coral-soft"
                  >
                    Eliminar
                  </button>
                </div>
              </Td>
            </tr>
          ))}
          {codes.length === 0 ? (
            <tr>
              <Td className="text-muted">Aún no hay códigos</Td>
            </tr>
          ) : null}
        </tbody>
      </Table>
    </div>
  );
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</span>
      {children}
    </div>
  );
}
