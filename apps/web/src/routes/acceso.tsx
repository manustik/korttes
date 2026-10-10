import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { motion } from 'motion/react';
import { LangToggle } from '@/components/ui/lang-toggle';
import { SeoMeta } from '@/components/ui/seo-meta';
import { destinationAfterAuth } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { useScreenTheme } from '@/lib/use-screen-theme';

export const Route = createFileRoute('/acceso')({
  beforeLoad: async () => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (!standalone) return;

    const { data } = await supabase.auth.getSession();
    if (!data.session) return;

    let destination: Awaited<ReturnType<typeof destinationAfterAuth>>;
    try {
      destination = await destinationAfterAuth();
    } catch {
      return;
    }
    throw redirect({ to: destination });
  },
  component: AccessChooser,
});

function AccessChooser() {
  const { t } = useI18n();
  useScreenTheme('dark');
  return (
    <main className="safe-top safe-bottom relative mx-auto flex min-h-dvh w-full flex-col overflow-hidden bg-ink px-6 text-surface md:max-w-md">
      <SeoMeta
        title={t('Acceso a Korttes')}
        description={t('Accede a Korttes como negocio, cliente o trabajador.')}
        path="/acceso"
        noIndex
      />
      <header className="relative flex items-center justify-between py-5">
        <Link to="/" className="font-display text-[23px] font-bold tracking-tight">
          korttes
        </Link>
        <LangToggle />
      </header>
      <section className="relative flex flex-1 flex-col justify-center">
        <motion.h1
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="font-display text-[clamp(2.5rem,13vw,3.25rem)] font-bold uppercase leading-[0.95] tracking-tight"
        >
          {t('¿Cómo quieres')}
          <br />
          <span className="text-lime">{t('entrar?')}</span>
        </motion.h1>
      </section>
      <motion.footer
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.16 }}
        className="relative flex flex-col gap-2.5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]"
      >
        <Link
          to="/login"
          search={{ next: '/panel', plan: 'free' }}
          className="flex h-[52px] items-center justify-center rounded-full bg-lime font-display text-base font-bold text-on-lime"
        >
          {t('Gestionar mi negocio')}
        </Link>
        <Link
          to="/mis-reservas"
          className="flex h-[52px] items-center justify-center rounded-full border border-white/25 font-display text-base font-bold text-surface"
        >
          {t('Clientes')}
        </Link>
        <Link
          to="/trabajador"
          className="flex h-[52px] items-center justify-center rounded-full border border-white/10 font-display text-base font-bold text-surface/80"
        >
          {t('Entrar como trabajador')}
        </Link>
        <p className="mt-2 text-center text-sm text-muted">
          {t('¿Todavía no usas Korttes?')}{' '}
          <Link to="/register" className="font-bold text-surface underline underline-offset-2">
            {t('Crear cuenta')}
          </Link>
        </p>
        <Link to="/legal" className="mt-3 text-center text-xs text-muted/70">
          {t('Legal')}
        </Link>
      </motion.footer>
    </main>
  );
}
