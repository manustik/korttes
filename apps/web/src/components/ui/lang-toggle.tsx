import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** Borderless CA/ES toggle that works on both light and dark backgrounds. */
export function LangToggle({ className }: { className?: string }) {
  const { lang, setLang } = useI18n();
  return (
    <div className={cn('inline-flex items-center gap-1', className)}>
      {(['ca', 'es'] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLang(l)}
          className={cn(
            'rounded-chip px-2.5 py-1 font-display text-xs font-bold uppercase tracking-wide transition-colors',
            lang === l ? 'bg-lime text-on-lime' : 'text-muted hover:opacity-80',
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
