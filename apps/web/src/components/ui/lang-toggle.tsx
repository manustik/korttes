import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export function LangToggle({ className }: { className?: string }) {
  const { lang, setLang } = useI18n();
  return (
    <div
      className={cn(
        'inline-flex items-center rounded-full border border-line bg-white/60 p-0.5 text-xs font-semibold',
        className,
      )}
    >
      {(['ca', 'es'] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLang(l)}
          className={cn(
            'rounded-full px-2.5 py-1 uppercase tracking-wide transition-colors',
            lang === l ? 'bg-ink text-paper' : 'text-ink-faint hover:text-ink',
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
