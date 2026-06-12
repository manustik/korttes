import { cn } from '@/lib/utils';

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      role="status"
      aria-label="loading"
      className={cn(
        'inline-block size-5 animate-spin rounded-full border-2 border-ink/20 border-t-copper',
        className,
      )}
    />
  );
}

export function PageLoader() {
  return (
    <div className="flex min-h-[50svh] items-center justify-center">
      <Spinner className="size-7" />
    </div>
  );
}
