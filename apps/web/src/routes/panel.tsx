import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router';
import { CalendarDays, Settings } from 'lucide-react';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import type { Salon } from '@/lib/types';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/panel')({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: '/login' });
    const { salon, isCustomer } = await adminApi<{ salon: Salon | null; isCustomer: boolean }>(
      '/me',
    );
    if (!salon) {
      // Client accounts have no salon — send them to their bookings instead
      // of the salon onboarding.
      throw redirect({ to: isCustomer ? '/my' : '/onboarding' });
    }
    return { salon };
  },
  component: PanelLayout,
});

function PanelLayout() {
  const { t } = useI18n();
  return (
    <div className="mx-auto flex min-h-svh max-w-md flex-col">
      <div className="flex-1 pb-24">
        <Outlet />
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-md items-stretch pb-[env(safe-area-inset-bottom)]">
          <TabLink
            to="/panel"
            label={t('Agenda')}
            icon={<CalendarDays className="size-5" />}
            exact
          />
          <TabLink
            to="/panel/settings"
            label={t('Ajustos')}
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
    <Link
      to={to}
      activeOptions={{ exact }}
      className="flex flex-1 flex-col items-center gap-1 py-2.5 text-ink-faint"
      activeProps={{ className: cn('text-copper') }}
    >
      {icon}
      <span className="text-[11px] font-semibold tracking-wide">{label}</span>
    </Link>
  );
}
