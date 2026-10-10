import { createFileRoute, Link, Outlet, redirect, useRouterState } from '@tanstack/react-router';
import { BarChart3, CalendarDays, Settings, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { PlanContent } from '@/components/panel/plan';
import { destinationAfterAuth, getMe } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/panel')({
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getSession();
    if (!data.session)
      throw redirect({ to: '/login', search: { next: location.href, plan: 'free' } });
    // getMe() is cached/deduped so preloads don't flood /admin/me.
    const { salon } = await getMe();
    if (!salon) throw redirect({ to: await destinationAfterAuth() });
    if (salon.accessSuspended) throw redirect({ to: '/activate' });
  },
  component: PanelLayout,
});

function PanelLayout() {
  const { t } = useI18n();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return (
    <div className="relative mx-auto h-dvh w-full overflow-hidden md:max-w-md">
      {/* Content scrolls full-height so it passes behind the floating glass bar
          (the iOS 26 Liquid Glass look); the bottom inset keeps the last items
          clear of the bar. */}
      <div className="h-full min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pb-[calc(env(safe-area-inset-bottom)+5.5rem)]">
        <PlanContent pathname={pathname}>
          <Outlet />
        </PlanContent>
      </div>
      {/* Wrapper is click-through; only the capsule itself is interactive. */}
      <nav className="pointer-events-none absolute inset-x-0 bottom-0 z-40 px-4 pb-[calc(env(safe-area-inset-bottom)+0.5rem)]">
        <div className="liquid-nav pointer-events-auto relative mx-auto flex max-w-md items-stretch overflow-hidden rounded-[26px]">
          {/* Top specular sheen catching the light, like real glass. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/55 to-transparent"
          />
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
          {/* Liquid-glass pill that slides to the active tab (shared layoutId). */}
          {isActive ? (
            <motion.span
              layoutId="nav-bubble"
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="absolute inset-x-2.5 inset-y-1 rounded-[18px] bg-lime/35 shadow-[inset_0_1px_1px_rgba(255,255,255,0.85),0_2px_8px_-2px_rgba(15,18,20,0.18)] ring-1 ring-inset ring-white/40"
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
