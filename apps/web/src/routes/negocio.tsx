import { createFileRoute, Link } from '@tanstack/react-router';
import { motion } from 'motion/react';
import { useEffect } from 'react';
import { LangToggle } from '@/components/ui/lang-toggle';
import { useI18n } from '@/lib/i18n';
import { useScreenTheme } from '@/lib/use-screen-theme';

export const Route = createFileRoute('/negocio')({
  component: NegocioLanding,
});

const rise = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
};

/** Salon-owner landing (Splash A · Hero): kicker + headline + sign up / log in. */
function NegocioLanding() {
  const { t } = useI18n();
  useScreenTheme('dark');
  // Stash a referral code from the invite link (?ref=) to prefill at activation.
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get('ref');
    if (ref) localStorage.setItem('korttes.ref', ref.toUpperCase());
  }, []);
  return (
    <main className="safe-top safe-bottom relative mx-auto flex min-h-dvh w-full flex-col overflow-hidden bg-ink px-6 text-surface md:max-w-md">
      <header className="relative flex items-center justify-between py-5">
        <div className="flex items-center gap-2">
          <Link
            to="/"
            aria-label={t('Atrás')}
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
        <motion.div {...rise} transition={{ duration: 0.5 }} className="flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-lime" aria-hidden="true" />
          <span className="font-display text-xs font-bold uppercase tracking-[0.14em] text-muted">
            {t('AGENDA PARA BARBERÍAS')}
          </span>
        </motion.div>

        <motion.h1
          {...rise}
          transition={{ duration: 0.5, delay: 0.06 }}
          className="mt-4 font-display text-[clamp(2.75rem,15vw,3.5rem)] font-bold uppercase leading-[0.92] tracking-tight"
        >
          {t('TU')}
          <br />
          <span className="text-lime">{t('AGENDA,')}</span>
          <br />
          {t('SIEMPRE LLENA')}
        </motion.h1>

        <motion.p
          {...rise}
          transition={{ duration: 0.5, delay: 0.12 }}
          className="mt-6 max-w-xs text-[15px] leading-relaxed text-muted"
        >
          {t('Reservas online 24/7 y recordatorios automáticos. Sin comisiones.')}
        </motion.p>
      </section>

      <motion.footer
        {...rise}
        transition={{ duration: 0.5, delay: 0.22 }}
        className="relative flex flex-col gap-2.5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]"
      >
        <Link
          to="/register"
          className="flex h-[52px] items-center justify-center rounded-full bg-lime font-display text-base font-bold tracking-tight text-on-lime transition-[filter] hover:brightness-95"
        >
          {t('Crea tu cuenta')}
        </Link>
        <Link
          to="/login"
          className="flex h-[52px] items-center justify-center rounded-full border border-white/25 font-display text-base font-bold tracking-tight text-surface transition-colors hover:bg-white/5"
        >
          {t('Entrar')}
        </Link>
      </motion.footer>
    </main>
  );
}
