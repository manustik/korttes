import type { InputHTMLAttributes, ReactNode } from 'react';
import { useId } from 'react';
import { cn } from '@/lib/utils';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'h-12 min-w-0 w-full max-w-full rounded-chip border border-hairline bg-surface px-4 text-[15px] text-ink',
        'placeholder:text-muted outline-none transition-colors',
        'focus:border-ink focus:ring-2 focus:ring-ink/10',
        className,
      )}
      {...props}
    />
  );
}

export function Field({
  label,
  hint,
  children,
  className,
  ...inputProps
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: ReactNode;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-semibold tracking-wide text-ink">
        {label}
      </label>
      {children ?? <Input id={id} {...inputProps} />}
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
