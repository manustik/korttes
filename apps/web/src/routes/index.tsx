import { createFileRoute, Link } from '@tanstack/react-router';
import { motion } from 'motion/react';
import { LangToggle } from '@/components/ui/lang-toggle';
import { useI18n } from '@/lib/i18n';
import { useScreenTheme } from '@/lib/use-screen-theme';

export const Route = createFileRoute('/')({
  component: ChooserPage,
});

const rise = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
};

/** Entry chooser: business (salon) vs client. One app, two doors. */
function ChooserPage() {
  const { t } = useI18n();
  useScreenTheme('dark');
  return (
    <main className="safe-top safe-bottom relative mx-auto flex min-h-dvh w-full flex-col overflow-hidden bg-ink px-6 text-surface md:max-w-md">
      <header className="relative flex items-center justify-between py-5">
        <span className="font-display text-[23px] font-bold tracking-tight">korttes</span>
        <LangToggle />
      </header>

      <section className="relative flex flex-1 flex-col justify-center">
        <motion.h1
          {...rise}
          transition={{ duration: 0.5 }}
          className="font-display text-[clamp(2.5rem,13vw,3.25rem)] font-bold uppercase leading-[0.95] tracking-tight"
        >
          {t('Reservas online')}
          <br />
          <span className="text-lime">{t('para peluquerías')}</span>
        </motion.h1>
      </section>

      <motion.footer
        {...rise}
        transition={{ duration: 0.5, delay: 0.16 }}
        className="relative flex flex-col gap-2.5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]"
      >
        <p className="mb-1 text-[15px] text-muted">{t('¿Cómo quieres empezar?')}</p>
        <Link
          to="/negocio"
          className="flex h-[52px] items-center justify-center rounded-full bg-lime font-display text-base font-bold tracking-tight text-on-lime transition-[filter] hover:brightness-95"
        >
          {t('Para tu negocio')}
        </Link>
        <Link
          to="/cliente"
          className="flex h-[52px] items-center justify-center rounded-full border border-white/25 font-display text-base font-bold tracking-tight text-surface transition-colors hover:bg-white/5"
        >
          {t('Clientes')}
        </Link>
        <Link
          to="/trabajador"
          className="mt-1 text-center text-sm font-medium text-muted underline-offset-2 hover:text-surface hover:underline"
        >
          {t('Soy trabajador')}
        </Link>
        <Link
          to="/legal"
          className="mt-3 text-center text-xs text-muted/70 underline-offset-2 hover:text-muted hover:underline"
        >
          {t('Legal')}
        </Link>
      </motion.footer>
    </main>
  );
}
