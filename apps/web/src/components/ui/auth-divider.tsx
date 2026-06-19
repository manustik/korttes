import { useI18n } from '@/lib/i18n';

const HAS_GOOGLE = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);

/** "o" divider — only shown when the Google button is available. */
export function AuthDivider() {
  const { t } = useI18n();
  if (!HAS_GOOGLE) return null;
  return (
    <div className="my-5 flex items-center gap-3 text-xs text-muted">
      <span className="h-px flex-1 bg-hairline" />
      {t('o')}
      <span className="h-px flex-1 bg-hairline" />
    </div>
  );
}
