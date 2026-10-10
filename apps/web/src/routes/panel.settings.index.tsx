import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import {
  Boxes,
  CalendarOff,
  ChevronRight,
  CircleUserRound,
  Clock,
  CreditCard,
  FileText,
  Gift,
  LifeBuoy,
  LogOut,
  Repeat,
  Scissors,
  Shield,
  Stamp,
  Star,
  Store,
  Users,
} from 'lucide-react';
import { PlanUsage, usePlan } from '@/components/panel/plan';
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
  { to: '/panel/settings/loyalty', label: 'CRM y fidelización', icon: Stamp },
  { to: '/panel/settings/operations', label: 'Caja e inventario', icon: Boxes },
  { to: '/panel/settings/reviews', label: 'Reseñas', icon: Star },
  { to: '/panel/settings/rebook', label: 'Recordar a clientes', icon: Repeat },
  { to: '/panel/settings/billing', label: 'Suscripción', icon: CreditCard },
  { to: '/panel/settings/referral', label: 'Invita y gana', icon: Gift },
  { to: '/cuenta', label: 'Cuenta y privacidad', icon: CircleUserRound },
  { to: '/legal', label: 'Legal', icon: FileText },
] as const;

const SUPPORT_MAILTO =
  'mailto:contacto@korttes.com?subject=Ayuda%20korttes&body=%0A%0A—%0AEscríbenos%20tu%20consulta%20y%20te%20ayudamos.';

function SettingsIndexPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const plan = usePlan();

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

      <EnablePush className="mb-4" description={t('Avísame de nuevas reservas y cancelaciones')} />
      <div className="mb-4">
        <PlanUsage />
      </div>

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
            {plan.data?.plan === 'free' &&
              [
                'CRM y fidelización',
                'Caja e inventario',
                'Reseñas',
                'Recordar a clientes',
              ].includes(label) && (
                <span className="rounded-full bg-ink px-2 py-1 text-[10px] font-bold text-lime">
                  PRO
                </span>
              )}
            <ChevronRight className="size-4 text-muted" />
          </Link>
        ))}
      </nav>

      <a
        href={SUPPORT_MAILTO}
        className="mt-3 flex min-h-14 items-center gap-3 rounded-card border border-hairline bg-surface px-4 py-3 transition-colors hover:bg-paper-soft"
      >
        <span className="flex size-9 items-center justify-center rounded-xl bg-lime/20 text-ink">
          <LifeBuoy className="size-4.5" />
        </span>
        <span className="flex-1 text-[15px] font-medium">{t('Ayuda y soporte')}</span>
        <ChevronRight className="size-4 text-muted" />
      </a>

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
