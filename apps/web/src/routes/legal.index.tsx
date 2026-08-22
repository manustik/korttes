import { createFileRoute, Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { SeoMeta } from '@/components/ui/seo-meta';
import { useI18n } from '@/lib/i18n';

export const Route = createFileRoute('/legal/')({
  component: LegalIndex,
});

const DOCS = [
  { slug: 'privacidad', label: 'Política de privacidad' },
  { slug: 'terminos', label: 'Términos y condiciones' },
  { slug: 'cookies', label: 'Política de cookies' },
  { slug: 'aviso-legal', label: 'Aviso legal' },
] as const;

function LegalIndex() {
  const { t } = useI18n();
  return (
    <main className="px-5 py-6">
      <SeoMeta
        title={t('Información legal | Korttes')}
        description={t(
          'Documentación legal, privacidad, condiciones y política de cookies de Korttes.',
        )}
        path="/legal"
      />
      <h1 className="mb-4 font-display text-3xl font-bold tracking-tight">
        {t('Documentos legales')}
      </h1>
      <nav className="flex flex-col divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-surface">
        {DOCS.map(({ slug, label }) => (
          <Link
            key={slug}
            to="/legal/$doc"
            params={{ doc: slug }}
            className="flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-paper-soft"
          >
            <span className="flex-1 text-[15px] font-medium">{t(label)}</span>
            <ChevronRight className="size-4 text-muted" />
          </Link>
        ))}
      </nav>
    </main>
  );
}
