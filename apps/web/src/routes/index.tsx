import { createFileRoute, Link } from '@tanstack/react-router';
import { Scissors } from 'lucide-react';
import { motion } from 'motion/react';
import { LangToggle } from '@/components/ui/lang-toggle';
import { useI18n } from '@/lib/i18n';

export const Route = createFileRoute('/')({
  component: SplashPage,
});

const fadeUp = {
  initial: { opacity: 0, y: 16, filter: 'blur(4px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
};

function SplashPage() {
  const { t } = useI18n();
  return (
    <main className="safe-top safe-bottom relative mx-auto flex min-h-svh max-w-md flex-col px-6">
      <header className="flex items-center justify-between py-5">
        <span className="font-display text-2xl tracking-tight">korttes</span>
        <LangToggle />
      </header>

      <section className="flex flex-1 flex-col justify-center pb-24">
        <motion.div
          {...fadeUp}
          transition={{ duration: 0.5 }}
          className="mb-6 inline-flex size-14 items-center justify-center rounded-2xl bg-copper-soft text-copper"
        >
          <Scissors className="size-7" strokeWidth={1.75} />
        </motion.div>
        <motion.h1
          {...fadeUp}
          transition={{ duration: 0.5, delay: 0.08 }}
          className="font-display text-[2.75rem] leading-[1.05] tracking-tight text-balance"
        >
          {t('La teva agenda, sempre plena')}
        </motion.h1>
        <motion.p
          {...fadeUp}
          transition={{ duration: 0.5, delay: 0.16 }}
          className="mt-4 max-w-xs text-[15px] leading-relaxed text-ink-soft"
        >
          {t('Reserves online per a perruqueries. Senzill, ràpid i fet per al mòbil.')}
        </motion.p>
      </section>

      <motion.footer
        {...fadeUp}
        transition={{ duration: 0.5, delay: 0.24 }}
        className="sticky bottom-0 flex flex-col gap-2.5 bg-paper pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]"
      >
        <Link
          to="/register"
          className="flex h-13 items-center justify-center rounded-full bg-copper text-base font-medium text-paper shadow-float transition-colors hover:bg-copper-deep"
        >
          {t('Crea el teu compte')}
        </Link>
        <Link
          to="/login"
          className="flex h-13 items-center justify-center rounded-full border border-line text-base font-medium text-ink transition-colors hover:bg-paper-soft"
        >
          {t('Entra')}
        </Link>
      </motion.footer>
    </main>
  );
}
