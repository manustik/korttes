import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import {
  Banknote,
  Boxes,
  Minus,
  PackagePlus,
  Pencil,
  Plus,
  ReceiptText,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from '@/components/panel/settings-header';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { PageLoader } from '@/components/ui/spinner';
import { ApiError, adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';
import type { Service } from '@/lib/types';
import { cn, formatPrice } from '@/lib/utils';

export const Route = createFileRoute('/panel/settings/operations')({
  component: OperationsPage,
});

type Tab = 'products' | 'sales' | 'cash';
type PaymentMethod = 'cash' | 'card' | 'transfer' | 'bizum' | 'other';

interface Product {
  id: string;
  name: string;
  sku: string | null;
  priceCents: number;
  costCents: number;
  stockQuantity: number;
  lowStockThreshold: number;
  isActive: boolean;
}

interface ServiceUsage {
  serviceId: string;
  productId: string;
  quantity: number;
}

interface TeamOption {
  id: string;
  name: string;
}

interface ClientOption {
  id: string;
  name: string;
}

interface Sale {
  id: string;
  saleNumber: string;
  status: 'draft' | 'paid' | 'partial' | 'refunded' | 'cancelled';
  totalCents: number;
  refundedCents: number;
  paymentMethod: PaymentMethod | null;
  createdAt: string;
}

interface SaleRow {
  sale: Sale;
  clientName: string | null;
  stylistName: string | null;
}

interface CashSession {
  id: string;
  status: 'open' | 'closed';
  openingBalanceCents: number;
  expectedClosingCents: number | null;
  actualClosingCents: number | null;
  note: string | null;
  openedAt: string;
  closedAt: string | null;
}

interface CashSummary {
  session: CashSession;
  cashSalesCents: number;
  manualCents: number;
  expectedCents: number;
  movements: { id: string; amountCents: number; reason: string; createdAt: string }[];
}

interface SaleLine {
  key: string;
  kind: 'service' | 'product' | 'custom';
  referenceId: string;
  description: string;
  quantity: string;
  unitPrice: string;
}

const selectCls =
  'h-12 w-full rounded-chip border border-hairline bg-surface px-3 text-[15px] outline-none focus:border-ink';

function OperationsPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>('products');
  return (
    <main className="safe-top px-5 pb-10">
      <SettingsHeader title={t('Caja e inventario')} />
      <div className="mb-5 grid grid-cols-3 rounded-full border border-hairline bg-surface p-1">
        {(
          [
            ['products', 'Productos'],
            ['sales', 'Ventas'],
            ['cash', 'Caja'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              'h-9 rounded-full text-xs font-semibold',
              tab === id ? 'bg-ink text-paper' : 'text-muted',
            )}
          >
            {t(label)}
          </button>
        ))}
      </div>
      {tab === 'products' ? <ProductsPanel /> : null}
      {tab === 'sales' ? <SalesPanel /> : null}
      {tab === 'cash' ? <CashPanel /> : null}
    </main>
  );
}

function ProductsPanel() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['operations-products'],
    queryFn: () =>
      adminApi<{ products: Product[]; serviceUsage: ServiceUsage[] }>('/operations/products'),
  });
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [stock, setStock] = useState('0');
  const [lowStock, setLowStock] = useState('2');
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [delta, setDelta] = useState('');
  const [note, setNote] = useState('');

  const create = useMutation({
    mutationFn: () =>
      adminApi('/operations/products', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          sku: sku.trim() || null,
          priceCents: Math.round(Number(price || 0) * 100),
          costCents: Math.round(Number(cost || 0) * 100),
          stockQuantity: Number(stock || 0),
          lowStockThreshold: Number(lowStock || 0),
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['operations-products'] });
      setOpen(false);
      setName('');
      setSku('');
      toast.success(tx('Producto creado'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  const movement = useMutation({
    mutationFn: () =>
      adminApi(`/operations/products/${adjusting?.id}/movements`, {
        method: 'POST',
        body: JSON.stringify({
          kind: 'adjustment',
          quantityDelta: Number(delta),
          note: note.trim() || null,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['operations-products'] });
      setAdjusting(null);
      setDelta('');
      setNote('');
      toast.success(tx('Stock actualizado'));
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError && error.message === 'insufficient_stock'
          ? tx('No hay suficiente stock')
          : tx('No se ha podido guardar'),
      ),
  });
  const archive = useMutation({
    mutationFn: (id: string) => adminApi(`/operations/products/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['operations-products'] }),
  });
  const update = useMutation({
    mutationFn: () =>
      adminApi(`/operations/products/${editing?.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editing?.name.trim(),
          sku: editing?.sku?.trim() || null,
          priceCents: editing?.priceCents,
          costCents: editing?.costCents,
          lowStockThreshold: editing?.lowStockThreshold,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['operations-products'] });
      setEditing(null);
      toast.success(tx('Producto actualizado'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  const products = query.data?.products ?? [];
  const valid = name.trim().length > 0 && Number(price) >= 0 && Number(cost) >= 0;

  return (
    <section>
      <SectionHeading
        title={t('Productos e inventario')}
        description={t('Controla existencias, coste y avisos de stock bajo.')}
        open={open}
        setOpen={setOpen}
      />
      {open ? (
        <div className="mb-4 flex flex-col gap-3 rounded-card border border-lime/50 bg-lime/5 p-4">
          <Field
            label={t('Nombre')}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Field
            label={t('SKU o referencia')}
            value={sku}
            onChange={(event) => setSku(event.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={t('Precio (€)')}
              type="number"
              min="0"
              step="0.01"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
            />
            <Field
              label={t('Coste (€)')}
              type="number"
              min="0"
              step="0.01"
              value={cost}
              onChange={(event) => setCost(event.target.value)}
            />
            <Field
              label={t('Stock inicial')}
              type="number"
              min="0"
              value={stock}
              onChange={(event) => setStock(event.target.value)}
            />
            <Field
              label={t('Avisar por debajo de')}
              type="number"
              min="0"
              value={lowStock}
              onChange={(event) => setLowStock(event.target.value)}
            />
          </div>
          <Button disabled={!valid || create.isPending} onClick={() => create.mutate()}>
            {t('Crear producto')}
          </Button>
        </div>
      ) : null}
      {query.isLoading ? <PageLoader /> : null}
      <div className="flex flex-col gap-2">
        {products
          .filter((product) => product.isActive)
          .map((product) => {
            const low = product.stockQuantity <= product.lowStockThreshold;
            return (
              <div
                key={product.id}
                className={cn(
                  'rounded-card border bg-surface p-4',
                  low ? 'border-coral/40' : 'border-hairline',
                )}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      'flex size-10 shrink-0 items-center justify-center rounded-xl',
                      low ? 'bg-coral/10 text-coral' : 'bg-lime/20',
                    )}
                  >
                    <Boxes className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{product.name}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {product.sku || t('Sin referencia')} · {formatPrice(product.priceCents)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p
                      className={cn(
                        'font-display text-xl font-bold tabular-nums',
                        low && 'text-coral',
                      )}
                    >
                      {product.stockQuantity}
                    </p>
                    <p className="text-[10px] uppercase text-muted">{t('unidades')}</p>
                  </div>
                </div>
                {low ? (
                  <p className="mt-2 text-xs font-semibold text-coral">{t('Stock bajo')}</p>
                ) : null}
                <div className="mt-3 flex gap-2 border-t border-hairline pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setAdjusting(product);
                      setDelta('1');
                    }}
                    className="flex min-h-10 flex-1 items-center justify-center gap-2 rounded-full border border-hairline text-sm font-semibold"
                  >
                    <PackagePlus className="size-4" />
                    {t('Ajustar')}
                  </button>
                  <button
                    type="button"
                    aria-label={t('Editar producto')}
                    onClick={() => setEditing(product)}
                    className="flex size-10 items-center justify-center rounded-full border border-hairline text-muted"
                  >
                    <Pencil className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      window.confirm(t('¿Archivar este producto?')) && archive.mutate(product.id)
                    }
                    className="flex size-10 items-center justify-center rounded-full border border-hairline text-muted"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            );
          })}
      </div>
      {!query.isLoading && !products.some((product) => product.isActive) ? (
        <Empty text={t('Aún no tienes productos.')} />
      ) : null}

      <ServiceUsagePanel
        products={products.filter((product) => product.isActive)}
        usage={query.data?.serviceUsage ?? []}
      />

      {adjusting ? (
        <BottomSheet
          title={`${t('Ajustar stock')} · ${adjusting.name}`}
          onClose={() => setAdjusting(null)}
        >
          <Field
            label={t('Cambio de unidades')}
            hint={t('Usa un número negativo para retirar stock.')}
            type="number"
            value={delta}
            onChange={(event) => setDelta(event.target.value)}
          />
          <Field
            label={t('Motivo')}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <Button
            size="lg"
            disabled={!Number(delta) || movement.isPending}
            onClick={() => movement.mutate()}
          >
            {t('Guardar ajuste')}
          </Button>
        </BottomSheet>
      ) : null}
      {editing ? (
        <BottomSheet title={t('Editar producto')} onClose={() => setEditing(null)}>
          <Field
            label={t('Nombre')}
            value={editing.name}
            onChange={(event) => setEditing({ ...editing, name: event.target.value })}
          />
          <Field
            label={t('SKU o referencia')}
            value={editing.sku ?? ''}
            onChange={(event) => setEditing({ ...editing, sku: event.target.value || null })}
          />
          <div className="grid grid-cols-2 gap-2">
            <Field
              label={t('Precio (€)')}
              type="number"
              min="0"
              step="0.01"
              value={editing.priceCents / 100}
              onChange={(event) =>
                setEditing({ ...editing, priceCents: Math.round(Number(event.target.value) * 100) })
              }
            />
            <Field
              label={t('Coste (€)')}
              type="number"
              min="0"
              step="0.01"
              value={editing.costCents / 100}
              onChange={(event) =>
                setEditing({ ...editing, costCents: Math.round(Number(event.target.value) * 100) })
              }
            />
          </div>
          <Field
            label={t('Avisar por debajo de')}
            type="number"
            min="0"
            value={editing.lowStockThreshold}
            onChange={(event) =>
              setEditing({ ...editing, lowStockThreshold: Number(event.target.value) || 0 })
            }
          />
          <p className="text-xs text-muted">
            {t('El stock se modifica desde Ajustar para conservar el historial de movimientos.')}
          </p>
          <Button
            size="lg"
            disabled={!editing.name.trim() || update.isPending}
            onClick={() => update.mutate()}
          >
            {t('Guardar cambios')}
          </Button>
        </BottomSheet>
      ) : null}
    </section>
  );
}

function ServiceUsagePanel({ products, usage }: { products: Product[]; usage: ServiceUsage[] }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const servicesQuery = useQuery({
    queryKey: ['services'],
    queryFn: () => adminApi<{ services: Service[] }>('/services'),
  });
  const services = (servicesQuery.data?.services ?? []).filter(
    (service) => service.isActive && service.kind === 'standard',
  );
  const [serviceId, setServiceId] = useState('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!serviceId) {
      setQuantities({});
      return;
    }
    setQuantities(
      Object.fromEntries(
        usage
          .filter((row) => row.serviceId === serviceId)
          .map((row) => [row.productId, row.quantity]),
      ),
    );
  }, [serviceId, usage]);

  const save = useMutation({
    mutationFn: () =>
      adminApi(`/operations/services/${serviceId}/products`, {
        method: 'PUT',
        body: JSON.stringify({
          products: Object.entries(quantities)
            .filter(([, quantity]) => quantity > 0)
            .map(([productId, quantity]) => ({ productId, quantity })),
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['operations-products'] });
      toast.success(tx('Consumo automático guardado'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  return (
    <div className="mt-8 border-t border-hairline pt-6">
      <h3 className="font-display text-lg font-bold">{t('Consumo por servicio')}</h3>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        {t('Descuenta automáticamente productos del inventario al completar una cita.')}
      </p>
      {!products.length ? (
        <p className="mt-3 text-sm text-muted">
          {t('Crea un producto para configurar su consumo.')}
        </p>
      ) : (
        <>
          <select
            value={serviceId}
            onChange={(event) => setServiceId(event.target.value)}
            className={`${selectCls} mt-4`}
          >
            <option value="">{t('Selecciona un servicio')}</option>
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name}
              </option>
            ))}
          </select>
          {serviceId ? (
            <div className="mt-3 rounded-card border border-hairline bg-surface p-4">
              <div className="flex flex-col gap-3">
                {products.map((product) => (
                  <div key={product.id} className="grid grid-cols-[1fr_92px] items-center gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{product.name}</p>
                      <p className="text-xs text-muted">
                        {t('Stock')}: {product.stockQuantity}
                      </p>
                    </div>
                    <input
                      aria-label={`${t('Unidades de')} ${product.name}`}
                      type="number"
                      min="0"
                      step="1"
                      value={quantities[product.id] ?? 0}
                      onChange={(event) =>
                        setQuantities((current) => ({
                          ...current,
                          [product.id]: Math.max(0, Number(event.target.value) || 0),
                        }))
                      }
                      className="h-10 rounded-chip border border-hairline bg-paper px-3 text-right text-sm outline-none focus:border-ink"
                    />
                  </div>
                ))}
              </div>
              <Button
                variant="outline"
                className="mt-4 w-full"
                disabled={save.isPending}
                onClick={() => save.mutate()}
              >
                {t('Guardar consumo')}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function SalesPanel() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const salesQuery = useQuery({
    queryKey: ['operations-sales'],
    queryFn: () => adminApi<{ sales: SaleRow[] }>('/operations/sales'),
  });
  const productsQuery = useQuery({
    queryKey: ['operations-products'],
    queryFn: () => adminApi<{ products: Product[] }>('/operations/products'),
  });
  const servicesQuery = useQuery({
    queryKey: ['services'],
    queryFn: () => adminApi<{ services: Service[] }>('/services'),
  });
  const clientsQuery = useQuery({
    queryKey: ['crm-clients', 'sales'],
    queryFn: () => adminApi<{ clients: ClientOption[] }>('/crm/clients?segment=all'),
  });
  const teamQuery = useQuery({
    queryKey: ['team'],
    queryFn: () => adminApi<{ team: TeamOption[] }>('/team'),
  });
  const [open, setOpen] = useState(false);
  const [clientId, setClientId] = useState('');
  const [stylistId, setStylistId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [discount, setDiscount] = useState('0');
  const [tax, setTax] = useState('0');
  const [tip, setTip] = useState('0');
  const [invoice, setInvoice] = useState('');
  const [lines, setLines] = useState<SaleLine[]>([newSaleLine()]);
  const [refunding, setRefunding] = useState<Sale | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [restock, setRestock] = useState(true);

  const register = useMutation({
    mutationFn: async () => {
      const created = await adminApi<{ sale: Sale }>('/operations/sales', {
        method: 'POST',
        body: JSON.stringify({
          salonClientId: clientId || null,
          stylistId: stylistId || null,
          items: lines.map((line) => ({
            serviceId: line.kind === 'service' ? line.referenceId : null,
            productId: line.kind === 'product' ? line.referenceId : null,
            description: line.kind === 'custom' ? line.description.trim() : null,
            quantity: Number(line.quantity),
            unitPriceCents: line.unitPrice ? Math.round(Number(line.unitPrice) * 100) : null,
          })),
          discountCents: Math.round(Number(discount || 0) * 100),
          taxCents: Math.round(Number(tax || 0) * 100),
          tipCents: Math.round(Number(tip || 0) * 100),
        }),
      });
      try {
        return await adminApi(`/operations/sales/${created.sale.id}/finalize`, {
          method: 'POST',
          body: JSON.stringify({
            status: 'paid',
            paymentMethod,
            invoiceNumber: invoice.trim() || null,
          }),
        });
      } catch (error) {
        await adminApi(`/operations/sales/${created.sale.id}`, { method: 'DELETE' }).catch(
          () => undefined,
        );
        throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['operations-sales'] });
      qc.invalidateQueries({ queryKey: ['operations-products'] });
      qc.invalidateQueries({ queryKey: ['operations-cash'] });
      setOpen(false);
      setLines([newSaleLine()]);
      setDiscount('0');
      setTip('0');
      toast.success(tx('Venta registrada'));
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError && error.message === 'insufficient_stock'
          ? tx('No hay suficiente stock')
          : tx('No se ha podido guardar'),
      ),
  });
  const refund = useMutation({
    mutationFn: () => {
      const amountCents = Math.round(Number(refundAmount) * 100);
      const fullRefund =
        refunding != null && amountCents === refunding.totalCents - refunding.refundedCents;
      return adminApi(`/operations/sales/${refunding?.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({
          amountCents,
          restock: restock && fullRefund,
        }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['operations-sales'] });
      qc.invalidateQueries({ queryKey: ['operations-products'] });
      qc.invalidateQueries({ queryKey: ['operations-cash'] });
      setRefunding(null);
      setRefundAmount('');
      toast.success(tx('Devolución registrada'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  const products = (productsQuery.data?.products ?? []).filter((product) => product.isActive);
  const services = (servicesQuery.data?.services ?? []).filter((service) => service.isActive);
  const valid =
    lines.length > 0 &&
    lines.every(
      (line) =>
        Number(line.quantity) > 0 &&
        (line.kind === 'custom'
          ? line.description.trim().length > 0 && Number(line.unitPrice) >= 0
          : Boolean(line.referenceId)),
    );

  function updateLine(key: string, patch: Partial<SaleLine>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }
  function chooseReference(line: SaleLine, referenceId: string) {
    const reference =
      line.kind === 'service'
        ? services.find((item) => item.id === referenceId)
        : products.find((item) => item.id === referenceId);
    updateLine(line.key, {
      referenceId,
      unitPrice: reference ? String(reference.priceCents / 100) : '',
    });
  }

  return (
    <section>
      <SectionHeading
        title={t('Ventas del establecimiento')}
        description={t(
          'Registra cómo cobraste fuera de Korttes para tener caja, stock y estadísticas al día.',
        )}
        open={open}
        setOpen={setOpen}
      />
      {open ? (
        <div className="mb-4 flex flex-col gap-4 rounded-card border border-lime/50 bg-lime/5 p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('Cliente')}>
              <select
                className={selectCls}
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
              >
                <option value="">{t('Sin asignar')}</option>
                {clientsQuery.data?.clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('Profesional')}>
              <select
                className={selectCls}
                value={stylistId}
                onChange={(event) => setStylistId(event.target.value)}
              >
                <option value="">{t('Sin asignar')}</option>
                {teamQuery.data?.team.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold">{t('Conceptos')}</p>
              <button
                type="button"
                onClick={() => setLines((current) => [...current, newSaleLine()])}
                className="text-xs font-bold underline"
              >
                + {t('Añadir')}
              </button>
            </div>
            <div className="flex flex-col gap-3">
              {lines.map((line, index) => (
                <div key={line.key} className="rounded-card border border-hairline bg-surface p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold uppercase text-muted">
                      {t('Concepto')} {index + 1}
                    </p>
                    {lines.length > 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setLines((current) => current.filter((item) => item.key !== line.key))
                        }
                      >
                        <Trash2 className="size-4 text-muted" />
                      </button>
                    ) : null}
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(['service', 'product', 'custom'] as const).map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() =>
                          updateLine(line.key, {
                            kind,
                            referenceId: '',
                            description: '',
                            unitPrice: '',
                          })
                        }
                        className={cn(
                          'h-9 rounded-chip border text-xs font-semibold',
                          line.kind === kind ? 'border-ink bg-ink text-paper' : 'border-hairline',
                        )}
                      >
                        {kind === 'service'
                          ? t('Servicio')
                          : kind === 'product'
                            ? t('Producto')
                            : t('Libre')}
                      </button>
                    ))}
                  </div>
                  {line.kind === 'custom' ? (
                    <Field
                      className="mt-2"
                      label={t('Descripción')}
                      value={line.description}
                      onChange={(event) =>
                        updateLine(line.key, { description: event.target.value })
                      }
                    />
                  ) : (
                    <Field
                      className="mt-2"
                      label={line.kind === 'service' ? t('Servicio') : t('Producto')}
                    >
                      <select
                        className={selectCls}
                        value={line.referenceId}
                        onChange={(event) => chooseReference(line, event.target.value)}
                      >
                        <option value="">{t('Selecciona…')}</option>
                        {(line.kind === 'service' ? services : products).map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <Field
                      label={t('Cantidad')}
                      type="number"
                      min="1"
                      value={line.quantity}
                      onChange={(event) => updateLine(line.key, { quantity: event.target.value })}
                    />
                    <Field
                      label={t('Precio unitario (€)')}
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.unitPrice}
                      onChange={(event) => updateLine(line.key, { unitPrice: event.target.value })}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Field
              label={t('Descuento (€)')}
              type="number"
              min="0"
              step="0.01"
              value={discount}
              onChange={(event) => setDiscount(event.target.value)}
            />
            <Field
              label={t('Impuestos (€)')}
              type="number"
              min="0"
              step="0.01"
              value={tax}
              onChange={(event) => setTax(event.target.value)}
            />
            <Field
              label={t('Propina (€)')}
              type="number"
              min="0"
              step="0.01"
              value={tip}
              onChange={(event) => setTip(event.target.value)}
            />
          </div>
          <Field label={t('Método de cobro')}>
            <select
              className={selectCls}
              value={paymentMethod}
              onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}
            >
              <option value="cash">{t('Efectivo')}</option>
              <option value="card">{t('Tarjeta')}</option>
              <option value="transfer">{t('Transferencia')}</option>
              <option value="bizum">Bizum</option>
              <option value="other">{t('Otro')}</option>
            </select>
          </Field>
          <Field
            label={t('Número de factura o ticket')}
            value={invoice}
            onChange={(event) => setInvoice(event.target.value)}
          />
          <p className="rounded-card bg-paper p-3 text-xs leading-relaxed text-muted">
            {t(
              'Korttes solo registra esta operación. No cobra ni transfiere dinero entre el negocio y el cliente.',
            )}
          </p>
          <Button disabled={!valid || register.isPending} onClick={() => register.mutate()}>
            {register.isPending ? t('Guardando…') : t('Registrar venta')}
          </Button>
        </div>
      ) : null}
      {salesQuery.isLoading ? <PageLoader /> : null}
      <div className="flex flex-col gap-2">
        {salesQuery.data?.sales.map(({ sale, clientName, stylistName }) => (
          <div key={sale.id} className="rounded-card border border-hairline bg-surface p-3">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-lime/20">
                <ReceiptText className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{clientName || t('Venta sin cliente')}</p>
                <p className="truncate text-xs text-muted">
                  {sale.saleNumber}
                  {stylistName ? ` · ${stylistName}` : ''}
                </p>
              </div>
              <div className="text-right">
                <p className="font-display font-bold">
                  {formatPrice(sale.totalCents - sale.refundedCents)}
                </p>
                <p className="text-[10px] uppercase text-muted">
                  {saleStatusLabel(sale.status, t)}
                </p>
              </div>
            </div>
            {['paid', 'partial'].includes(sale.status) && sale.refundedCents < sale.totalCents ? (
              <button
                type="button"
                onClick={() => {
                  setRefunding(sale);
                  setRefundAmount(((sale.totalCents - sale.refundedCents) / 100).toFixed(2));
                }}
                className="mt-3 min-h-9 w-full rounded-full border border-hairline text-xs font-semibold text-muted"
              >
                {t('Registrar devolución')}
              </button>
            ) : null}
          </div>
        ))}
      </div>
      {!salesQuery.isLoading && !salesQuery.data?.sales.length ? (
        <Empty text={t('Aún no hay ventas registradas.')} />
      ) : null}
      {refunding ? (
        <BottomSheet title={t('Registrar devolución')} onClose={() => setRefunding(null)}>
          <p className="rounded-card bg-surface p-3 text-sm text-muted">
            {refunding.saleNumber} · {t('Pendiente de devolver')}:{' '}
            <strong className="text-ink">
              {formatPrice(refunding.totalCents - refunding.refundedCents)}
            </strong>
          </p>
          <Field
            label={t('Importe devuelto (€)')}
            type="number"
            min="0.01"
            max={(refunding.totalCents - refunding.refundedCents) / 100}
            step="0.01"
            value={refundAmount}
            onChange={(event) => setRefundAmount(event.target.value)}
          />
          <label className="flex items-start gap-3 rounded-card border border-hairline bg-surface p-3 text-sm">
            <input
              type="checkbox"
              checked={
                restock &&
                Math.round(Number(refundAmount) * 100) ===
                  refunding.totalCents - refunding.refundedCents
              }
              disabled={
                Math.round(Number(refundAmount) * 100) !==
                refunding.totalCents - refunding.refundedCents
              }
              onChange={(event) => setRestock(event.target.checked)}
              className="mt-0.5 size-4 accent-lime"
            />
            <span>
              <strong className="block">{t('Devolver productos al inventario')}</strong>
              <span className="text-xs text-muted">
                {t('Disponible al devolver el importe pendiente completo.')}
              </span>
            </span>
          </label>
          <Button
            variant="danger"
            size="lg"
            disabled={
              refund.isPending ||
              Number(refundAmount) <= 0 ||
              Math.round(Number(refundAmount) * 100) >
                refunding.totalCents - refunding.refundedCents
            }
            onClick={() => refund.mutate()}
          >
            {t('Confirmar devolución')}
          </Button>
        </BottomSheet>
      ) : null}
    </section>
  );
}

function CashPanel() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['operations-cash'],
    queryFn: () =>
      adminApi<{ sessions: CashSession[]; current: CashSummary | null }>(
        '/operations/cash-sessions',
      ),
  });
  const [opening, setOpening] = useState('0');
  const [actual, setActual] = useState('');
  const [movement, setMovement] = useState('');
  const [reason, setReason] = useState('');
  const open = useMutation({
    mutationFn: () =>
      adminApi('/operations/cash-sessions', {
        method: 'POST',
        body: JSON.stringify({ openingBalanceCents: Math.round(Number(opening || 0) * 100) }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['operations-cash'] });
      toast.success(tx('Caja abierta'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  const addMovement = useMutation({
    mutationFn: () =>
      adminApi(`/operations/cash-sessions/${query.data?.current?.session.id}/movements`, {
        method: 'POST',
        body: JSON.stringify({
          amountCents: Math.round(Number(movement) * 100),
          reason: reason.trim(),
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['operations-cash'] });
      setMovement('');
      setReason('');
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  const close = useMutation({
    mutationFn: () =>
      adminApi(`/operations/cash-sessions/${query.data?.current?.session.id}/close`, {
        method: 'POST',
        body: JSON.stringify({ actualClosingCents: Math.round(Number(actual) * 100) }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['operations-cash'] });
      setActual('');
      toast.success(tx('Caja cerrada'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });
  if (query.isLoading) return <PageLoader />;
  const current = query.data?.current;
  if (!current)
    return (
      <section>
        <h2 className="font-display text-xl font-bold">{t('Caja diaria')}</h2>
        <p className="mt-1 mb-5 text-sm text-muted">
          {t(
            'Abre la caja con el efectivo inicial. Las ventas en efectivo se sumarán automáticamente.',
          )}
        </p>
        <div className="rounded-card border border-hairline bg-surface p-4">
          <Banknote className="mb-4 size-8 text-muted" />
          <Field
            label={t('Efectivo inicial (€)')}
            type="number"
            min="0"
            step="0.01"
            value={opening}
            onChange={(event) => setOpening(event.target.value)}
          />
          <Button className="mt-3 w-full" disabled={open.isPending} onClick={() => open.mutate()}>
            {t('Abrir caja')}
          </Button>
        </div>
        <ClosedSessions sessions={query.data?.sessions ?? []} />
      </section>
    );
  return (
    <section>
      <div className="rounded-[24px] bg-ink p-5 text-paper">
        <p className="text-xs font-semibold uppercase tracking-wide text-paper/60">
          {t('Caja abierta')}
        </p>
        <p className="mt-2 font-display text-4xl font-bold tabular-nums">
          {formatPrice(current.expectedCents)}
        </p>
        <p className="mt-1 text-sm text-paper/60">{t('Efectivo esperado')}</p>
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-paper/15 pt-4 text-xs">
          <div>
            <p className="text-paper/50">{t('Inicial')}</p>
            <p className="mt-1 font-semibold">{formatPrice(current.session.openingBalanceCents)}</p>
          </div>
          <div>
            <p className="text-paper/50">{t('Ventas')}</p>
            <p className="mt-1 font-semibold">{formatPrice(current.cashSalesCents)}</p>
          </div>
          <div>
            <p className="text-paper/50">{t('Movimientos')}</p>
            <p className="mt-1 font-semibold">{formatPrice(current.manualCents)}</p>
          </div>
        </div>
      </div>
      <div className="mt-4 rounded-card border border-hairline bg-surface p-4">
        <p className="mb-3 font-semibold">{t('Entrada o salida manual')}</p>
        <div className="grid grid-cols-2 gap-2">
          <Field
            label={t('Importe (€)')}
            hint={t('Negativo para una salida')}
            type="number"
            step="0.01"
            value={movement}
            onChange={(event) => setMovement(event.target.value)}
          />
          <Field
            label={t('Motivo')}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
        <Button
          variant="outline"
          className="mt-3 w-full"
          disabled={!Number(movement) || !reason.trim() || addMovement.isPending}
          onClick={() => addMovement.mutate()}
        >
          {t('Añadir movimiento')}
        </Button>
      </div>
      <div className="mt-4 rounded-card border border-coral/20 bg-surface p-4">
        <p className="font-semibold">{t('Cerrar caja')}</p>
        <p className="mt-0.5 mb-3 text-xs text-muted">
          {t('Introduce el efectivo contado para calcular la diferencia.')}
        </p>
        <Field
          label={t('Efectivo real (€)')}
          type="number"
          min="0"
          step="0.01"
          value={actual}
          onChange={(event) => setActual(event.target.value)}
        />
        <Button
          variant="danger"
          className="mt-3 w-full"
          disabled={!actual || close.isPending}
          onClick={() => close.mutate()}
        >
          {t('Cerrar y cuadrar')}
        </Button>
      </div>
      <ClosedSessions
        sessions={query.data?.sessions.filter((session) => session.status === 'closed') ?? []}
      />
    </section>
  );
}

function ClosedSessions({ sessions }: { sessions: CashSession[] }) {
  const { t } = useI18n();
  if (!sessions.length) return null;
  return (
    <div className="mt-6">
      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
        {t('Cierres anteriores')}
      </p>
      <div className="flex flex-col gap-2">
        {sessions.slice(0, 10).map((session) => (
          <div
            key={session.id}
            className="flex items-center justify-between rounded-card border border-hairline bg-surface p-3 text-sm"
          >
            <span>
              {new Intl.DateTimeFormat('es-ES', {
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              }).format(new Date(session.openedAt))}
            </span>
            <span className="font-semibold">{formatPrice(session.actualClosingCents ?? 0)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SectionHeading({
  title,
  description,
  open,
  setOpen,
}: {
  title: string;
  description: string;
  open: boolean;
  setOpen: (value: boolean) => void;
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-4">
      <div>
        <h2 className="font-display text-xl font-bold">{title}</h2>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lime"
      >
        <Plus className={cn('size-4 transition-transform', open && 'rotate-45')} />
      </button>
    </div>
  );
}

function BottomSheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50">
      <button
        type="button"
        aria-label={t('Cerrar')}
        onClick={onClose}
        className="absolute inset-0"
      />
      <section className="safe-bottom relative w-full max-w-md rounded-t-[28px] bg-paper p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 items-center justify-center rounded-full border border-hairline"
          >
            <Minus className="size-4" />
          </button>
        </div>
        <div className="flex flex-col gap-3">{children}</div>
      </section>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="rounded-card border border-dashed border-hairline p-7 text-center text-sm text-muted">
      {text}
    </p>
  );
}

function newSaleLine(): SaleLine {
  return {
    key: crypto.randomUUID(),
    kind: 'service',
    referenceId: '',
    description: '',
    quantity: '1',
    unitPrice: '',
  };
}

function saleStatusLabel(status: Sale['status'], t: (key: string) => string): string {
  return {
    draft: t('Borrador'),
    paid: t('Cobrada'),
    partial: t('Parcial'),
    refunded: t('Devuelta'),
    cancelled: t('Cancelada'),
  }[status];
}
