import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import {
  CalendarOff,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  LogOut,
  Scissors,
  Shield,
  Store,
  Users,
} from 'lucide-react';
import { EnablePush } from '@/components/ui/enable-push';
import { LangToggle } from '@/components/ui/lang-toggle';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

export const Route = createFileRoute('/panel/settings/')({
  component: SettingsIndexPage,
});

const ITEMS = [
  { to: '/panel/settings/profile', label: 'Perfil', icon: Store },
  { to: '/panel/settings/hours', label: 'Horario', icon: Clock },
  { to: '/panel/settings/stylists', label: 'Equipo', icon: Users },
  { to: '/panel/settings/services', label: 'Servicios', icon: Scissors },
  { to: '/panel/settings/festivos', label: 'Festivos', icon: CalendarOff },
  { to: '/panel/settings/protection', label: 'Protección', icon: Shield },
  { to: '/panel/settings/billing', label: 'Suscripción', icon: CreditCard },
  { to: '/legal', label: 'Legal', icon: FileText },
] as const;

function SettingsIndexPage() {
  const { t } = useI18n();
  const navigate = useNavigate();

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: '/login' });
  }

  return (
    <main className="safe-top px-5">
      <header className="flex items-center justify-between py-4">
        <h1 className="font-display text-3xl font-bold tracking-tight">{t('Ajustes')}</h1>
        <LangToggle />
      </header>

      <EnablePush
        className="mb-4"
        description={t('Avísame de nuevas reservas y cancelaciones')}
      />

      <nav className="flex flex-col divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-surface">
        {ITEMS.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-paper-soft"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-lime/20 text-ink">
              <Icon className="size-4.5" />
            </span>
            <span className="flex-1 text-[15px] font-medium">{t(label)}</span>
            <ChevronRight className="size-4 text-muted" />
          </Link>
        ))}
      </nav>

      <button
        type="button"
        onClick={signOut}
        className="mt-6 flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-hairline py-3 text-[15px] font-medium text-muted transition-colors hover:bg-paper-soft"
      >
        <LogOut className="size-4" />
        {t('Cerrar sesión')}
      </button>
    </main>
  );
}
