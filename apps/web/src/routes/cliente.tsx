import { createFileRoute, Link } from '@tanstack/react-router';
import { motion } from 'motion/react';
import { LangToggle } from '@/components/ui/lang-toggle';
import { useI18n } from '@/lib/i18n';
import { useScreenTheme } from '@/lib/use-screen-theme';

export const Route = createFileRoute('/cliente')({
  component: ClientePage,
});

const rise = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
};

/**
 * Client-facing entry. Clients normally book from their salon's link/QR, so
 * this generic screen just explains how to reserve. (A "ver mis citas" account
 * view can be added later, once the customer-account feature exists.)
 */
function ClientePage() {
  const { t } = useI18n();
  useScreenTheme('dark');
  return (
    <main className="safe-top safe-bottom relative mx-auto flex min-h-dvh w-full flex-col overflow-hidden bg-ink px-6 text-surface md:max-w-md">
      <header className="relative flex items-center justify-between py-5">
        <div className="flex items-center gap-2">
          <Link
            to="/"
            aria-label={t('Enrere')}
            className="-ml-1 flex size-8 items-center justify-center rounded-full text-surface/70 transition-colors hover:text-surface"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M15 6l-6 6 6 6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>
          <span className="font-display text-[23px] font-bold tracking-tight">korttes</span>
        </div>
        <LangToggle />
      </header>

      <section className="relative flex flex-1 flex-col justify-center pb-4">
        <motion.h1
          {...rise}
          transition={{ duration: 0.5 }}
          className="font-display text-[clamp(2.25rem,11vw,2.875rem)] font-bold uppercase leading-[0.95] tracking-tight"
        >
          {t('Reserva a la teva perruqueria en 30 segons')}
        </motion.h1>
        <motion.p
          {...rise}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mt-4 text-[15px] text-muted"
        >
          {t('Sense trucades ni esperes.')}
        </motion.p>

        <motion.div
          {...rise}
          transition={{ duration: 0.5, delay: 0.18 }}
          className="mt-8 flex items-start gap-3 rounded-card border border-white/10 bg-white/[0.04] p-4"
        >
          <span className="mt-0.5 shrink-0 text-lime">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <p className="text-[15px] leading-relaxed text-surface/90">
            {t('Per reservar, obre l’enllaç o escaneja el QR de la teva perruqueria.')}
          </p>
        </motion.div>
      </section>

      <motion.footer
        {...rise}
        transition={{ duration: 0.5, delay: 0.26 }}
        className="relative flex flex-col gap-2.5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]"
      >
        <p className="text-sm text-muted">{t('Ja has reservat abans?')}</p>
        <Link
          to="/login"
          search={{ next: '/mis-reservas' }}
          className="flex h-[52px] items-center justify-center rounded-full bg-lime font-display text-base font-bold tracking-tight text-on-lime transition-[filter] hover:brightness-95"
        >
          {t('Entra')}
        </Link>
        <Link
          to="/register"
          search={{ next: '/mis-reservas' }}
          className="flex h-[52px] items-center justify-center rounded-full border border-white/25 font-display text-base font-bold tracking-tight text-surface transition-colors hover:bg-white/5"
        >
          {t('Crea el teu compte')}
        </Link>
        <p className="mt-2 text-center text-sm text-muted">
          {t('No tens l’enllaç? Demana’l a la teva perruqueria.')}
        </p>
      </motion.footer>
    </main>
  );
}
