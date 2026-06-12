import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type Variant = 'primary' | 'outline' | 'ghost' | 'danger';
type Size = 'md' | 'lg' | 'sm';

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-copper text-paper shadow-card hover:bg-copper-deep active:scale-[0.98] disabled:bg-ink-faint',
  outline: 'border border-line bg-transparent text-ink hover:bg-paper-soft active:scale-[0.98]',
  ghost: 'bg-transparent text-ink-soft hover:bg-paper-soft hover:text-ink',
  danger: 'bg-danger-soft text-danger hover:bg-danger hover:text-paper active:scale-[0.98]',
};

const SIZES: Record<Size, string> = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-11 px-5 text-[15px]',
  lg: 'h-13 px-6 text-base',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export function Button({ className, variant = 'primary', size = 'md', ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-full font-medium',
        'transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-copper/50',
        'disabled:pointer-events-none disabled:opacity-60',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
}
