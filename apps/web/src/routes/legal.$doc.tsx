import { createFileRoute, Link } from '@tanstack/react-router';
import { SeoMeta } from '@/components/ui/seo-meta';
import { useI18n } from '@/lib/i18n';
import { currentLocale } from '@/lib/i18n-core';
import { LEGAL, LEGAL_SLUGS } from '@/lib/legal-content';

export const Route = createFileRoute('/legal/$doc')({
  component: LegalDocPage,
});

function LegalDocPage() {
  const { doc } = Route.useParams();
  const { t, lang } = useI18n();
  const key = LEGAL_SLUGS[doc];

  if (!key) {
    return (
      <main className="px-5 py-10 text-center">
        <p className="text-[15px] text-muted">{t('Documento no encontrado')}</p>
        <Link
          to="/legal"
          className="mt-3 inline-block font-bold text-ink underline underline-offset-2"
        >
          {t('Documentos legales')}
        </Link>
      </main>
    );
  }

  const d = LEGAL[key][lang === 'ca' ? 'ca' : 'es'];
  const updatedLabel = new Intl.DateTimeFormat(currentLocale(), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${d.updated}T12:00:00`));

  return (
    <main className="px-5 py-6">
      <SeoMeta
        title={`${d.title} | Korttes`}
        description={d.intro ?? `${d.title} de la plataforma Korttes.`}
        path={`/legal/${doc}`}
      />
      <h1 className="font-display text-3xl font-bold tracking-tight">{d.title}</h1>
      <p className="mt-1 text-xs text-muted">
        {t('Última actualización')}: {updatedLabel}
      </p>
      {d.intro ? <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">{d.intro}</p> : null}

      <div className="mt-6 flex flex-col gap-6">
        {d.sections.map((s) => (
          <section key={s.h}>
            <h2 className="font-display text-lg font-bold tracking-tight">{s.h}</h2>
            <div className="mt-1.5 flex flex-col gap-2">
              {s.p.map((para) => (
                <p key={para} className="text-[15px] leading-relaxed text-ink-soft">
                  {para}
                </p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
