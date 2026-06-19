import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type Variant = 'primary' | 'outline' | 'ghost' | 'danger';
type Size = 'md' | 'lg' | 'sm';

// Bold & modern: full pills, Space Grotesk bold labels, lime primary with ink text.
const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-lime text-on-lime hover:brightness-95 active:scale-[0.98] disabled:bg-hairline disabled:text-muted',
  outline: 'border border-hairline bg-transparent text-ink hover:bg-paper-soft active:scale-[0.98]',
  ghost: 'bg-transparent text-muted hover:bg-paper-soft hover:text-ink',
  danger: 'bg-coral text-white hover:brightness-95 active:scale-[0.98]',
};

const SIZES: Record<Size, string> = {
  sm: 'h-10 px-4 text-sm',
  md: 'h-12 px-5 text-[15px]',
  lg: 'h-[52px] px-6 text-base',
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
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-full',
        'font-display font-bold tracking-tight',
        'transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-lime',
        'disabled:pointer-events-none disabled:opacity-60',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
}
