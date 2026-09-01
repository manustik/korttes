import type { ReactNode } from 'react';
import { cn, formatPrice } from '@/lib/utils';

export const eur = (cents: number) => formatPrice(cents);

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('rounded-card border border-hairline bg-surface p-4 sm:p-5', className)}>
      {children}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <Card>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted sm:text-xs">
        {label}
      </p>
      <p className="mt-1.5 font-display text-2xl font-bold tracking-tight text-ink tabular-nums sm:mt-2 sm:text-3xl">
        {value}
      </p>
      {sub ? <p className="mt-1 text-xs leading-snug text-muted sm:text-sm">{sub}</p> : null}
    </Card>
  );
}

const SUB_STATUS: Record<string, { label: string; cls: string }> = {
  active: { label: 'Activa', cls: 'bg-lime/20 text-ink' },
  past_due: { label: 'Impagada', cls: 'bg-coral-soft text-coral' },
  canceled: { label: 'Cancelada', cls: 'bg-paper-soft text-muted' },
  none: { label: 'Sin suscr.', cls: 'bg-paper-soft text-muted' },
};

export function SubscriptionBadge({ status }: { status: string }) {
  const s = SUB_STATUS[status] ?? SUB_STATUS.none;
  return (
    <span className={cn('inline-block rounded-full px-2.5 py-1 text-xs font-semibold', s?.cls)}>
      {s?.label}
    </span>
  );
}

/** Hand-rolled bar chart over daily buckets — no charting dependency. */
export function BarChart({
  data,
  height = 160,
  format = (n) => String(n),
}: {
  data: { date: string; value: number }[];
  height?: number;
  format?: (n: number) => string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div>
      <div className="flex items-end gap-[2px]" style={{ height }}>
        {data.map((d) => (
          <div key={d.date} className="group relative flex flex-1 items-end" style={{ height }}>
            <div
              className="w-full rounded-t-sm bg-lime transition-colors group-hover:bg-ink"
              style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value > 0 ? 2 : 0 }}
            />
            <span className="pointer-events-none absolute -top-7 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded bg-ink px-2 py-1 text-xs text-surface group-hover:block">
              {d.date.slice(5)}: {format(d.value)}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-muted">
        <span>{data[0]?.date.slice(5)}</span>
        <span>{data[data.length - 1]?.date.slice(5)}</span>
      </div>
    </div>
  );
}

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-card border border-hairline bg-surface">
      <table className="w-full text-sm">{children}</table>
    </div>
  );
}

export function MobileList({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 md:hidden">{children}</div>;
}

export function MobileDataCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <article className={cn('rounded-card border border-hairline bg-surface p-4', className)}>
      {children}
    </article>
  );
}

export function DataPair({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <div className="mt-1 break-words text-sm font-medium text-ink tabular-nums">{value}</div>
    </div>
  );
}
export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <th
      className={cn(
        'border-b border-hairline px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted',
        className,
      )}
    >
      {children}
    </th>
  );
}
export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <td className={cn('border-b border-hairline px-4 py-3 text-ink', className)}>{children}</td>
  );
}
