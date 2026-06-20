import { createFileRoute, Link } from '@tanstack/react-router';
import { Scissors } from 'lucide-react';
import { motion } from 'motion/react';
import { LangToggle } from '@/components/ui/lang-toggle';
import { useI18n } from '@/lib/i18n';
import { useScreenTheme } from '@/lib/use-screen-theme';

export const Route = createFileRoute('/')({
  component: SplashPage,
});

const rise = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
};

/** Splash B — oversized solid-lime scissors up top, headline anchored low. */
function SplashPage() {
  const { t } = useI18n();
  useScreenTheme('dark');
  return (
    <main className="safe-top safe-bottom relative mx-auto flex min-h-dvh w-full md:max-w-md flex-col overflow-hidden bg-ink px-6 text-surface">
      {/* Oversized scissors motif — solid lime, per the Pencil design
          (440px, -18°, anchored off the right edge, upper area). */}
      <Scissors
        className="pointer-events-none absolute left-24 top-[54px] size-[440px] -rotate-[18deg] text-lime"
        strokeWidth={2}
      />

      <header className="relative flex items-center justify-between py-5">
        <span className="font-display text-[23px] font-bold tracking-tight">korttes</span>
        <LangToggle />
      </header>

      {/* Headline + subheadline sit low so they clear the scissors graphic. */}
      <section className="relative flex flex-1 flex-col justify-end pb-4">
        <motion.h1
          {...rise}
          transition={{ duration: 0.5 }}
          className="font-display text-[clamp(3rem,17vw,3.75rem)] font-bold uppercase leading-[0.92] tracking-tight"
        >
          {t('RESERVA')}
          <br />
          {t('EN')} <span className="text-lime">30</span>
          <br />
          {t('SEGONS')}
        </motion.h1>
        <motion.p
          {...rise}
          transition={{ duration: 0.5, delay: 0.12 }}
          className="mt-6 max-w-xs text-[15px] leading-relaxed text-muted"
        >
          {t('La teva propera cita al barber, sense trucades ni esperes.')}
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
          {t('Crea el teu compte')}
        </Link>
        <Link
          to="/login"
          className="flex h-[52px] items-center justify-center rounded-full border border-white/25 font-display text-base font-bold tracking-tight text-surface transition-colors hover:bg-white/5"
        >
          {t('Entra')}
        </Link>
      </motion.footer>
    </main>
  );
}
