import { createFileRoute, Link } from '@tanstack/react-router';
import { Scissors } from 'lucide-react';
import { motion } from 'motion/react';
import { LangToggle } from '@/components/ui/lang-toggle';
import { useI18n } from '@/lib/i18n';

export const Route = createFileRoute('/')({
  component: SplashPage,
});

const rise = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
};

/** Splash B — oversized motif, dark statement hero. */
function SplashPage() {
  const { t } = useI18n();
  return (
    <main className="safe-top safe-bottom relative mx-auto flex min-h-svh max-w-md flex-col overflow-hidden bg-ink px-6 text-surface">
      {/* Oversized scissors motif + coral spark */}
      <Scissors
        className="pointer-events-none absolute -right-14 top-20 size-[20rem] -rotate-[18deg] text-lime/[0.14]"
        strokeWidth={1.5}
      />
      <span className="pointer-events-none absolute right-8 top-28 font-display text-6xl text-coral">
        ✦
      </span>

      <header className="relative flex items-center justify-between py-5">
        <span className="font-display text-[23px] font-bold tracking-tight">korttes</span>
        <LangToggle />
      </header>

      <section className="relative flex flex-1 flex-col justify-center pb-28">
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
        className="sticky bottom-0 flex flex-col gap-2.5 bg-ink pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]"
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
