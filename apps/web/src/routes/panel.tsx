import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router';
import { BarChart3, CalendarDays, Settings, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { getMe } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/panel')({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: '/login' });
    // getMe() is cached/deduped so preloads don't flood /admin/me.
    const { salon } = await getMe();
    if (!salon) throw redirect({ to: '/onboarding' });
    // Panel is locked until the subscription is active.
    if (salon.subscriptionStatus !== 'active') throw redirect({ to: '/activate' });
  },
  component: PanelLayout,
});

function PanelLayout() {
  const { t } = useI18n();
  return (
    <div className="mx-auto flex min-h-svh w-full md:max-w-md flex-col">
      <div className="flex-1 pb-24">
        <Outlet />
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-paper/95 backdrop-blur">
        <div className="mx-auto flex w-full md:max-w-md items-stretch pb-[env(safe-area-inset-bottom)]">
          <TabLink
            to="/panel"
            label={t('Agenda')}
            icon={<CalendarDays className="size-5" />}
            exact
          />
          <TabLink to="/panel/stats" label={t('Resumen')} icon={<BarChart3 className="size-5" />} />
          <TabLink to="/panel/clients" label={t('Clientes')} icon={<Users className="size-5" />} />
          <TabLink
            to="/panel/settings"
            label={t('Ajustes')}
            icon={<Settings className="size-5" />}
          />
        </div>
      </nav>
    </div>
  );
}

function TabLink({
  to,
  label,
  icon,
  exact,
}: {
  to: string;
  label: string;
  icon: React.ReactNode;
  exact?: boolean;
}) {
  return (
    <Link to={to} activeOptions={{ exact }} className="relative flex flex-1 flex-col items-center">
      {({ isActive }) => (
        <span className="relative flex w-full flex-col items-center gap-1 py-2.5">
          {/* iOS-style bubble that slides to the active tab (shared layoutId). */}
          {isActive ? (
            <motion.span
              layoutId="nav-bubble"
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="absolute inset-x-3 inset-y-1 rounded-2xl bg-lime/25"
            />
          ) : null}
          <span
            className={cn('relative z-10 transition-colors', isActive ? 'text-ink' : 'text-muted')}
          >
            {icon}
          </span>
          <span
            className={cn(
              'relative z-10 text-[11px] font-semibold tracking-wide transition-colors',
              isActive ? 'text-ink' : 'text-muted',
            )}
          >
            {label}
          </span>
        </span>
      )}
    </Link>
  );
}
