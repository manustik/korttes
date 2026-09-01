import { createFileRoute, Link, Outlet, redirect, useNavigate } from '@tanstack/react-router';
import { BarChart3, CreditCard, LogOut, Store, Ticket } from 'lucide-react';
import { motion } from 'motion/react';
import { superadminApi } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/superadmin')({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: '/login', search: { next: '/superadmin' } });
    try {
      await superadminApi('/me');
    } catch {
      throw redirect({ to: '/login' });
    }
  },
  component: SuperadminLayout,
});

const NAV = [
  { to: '/superadmin', label: 'Resumen', icon: BarChart3 },
  { to: '/superadmin/salones', label: 'Salones', icon: Store },
  { to: '/superadmin/ingresos', label: 'Ingresos', icon: CreditCard },
  { to: '/superadmin/descuentos', label: 'Descuentos', icon: Ticket },
] as const;

function SuperadminLayout() {
  const navigate = useNavigate();
  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: '/login' });
  }
  return (
    <div className="min-h-svh bg-paper lg:flex">
      <header className="safe-top sticky top-0 z-40 border-b border-hairline bg-paper/90 backdrop-blur-xl lg:hidden">
        <div className="flex h-14 items-center justify-between px-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
          <div className="flex items-start">
            <span className="font-display text-xl font-bold tracking-tight">korttes</span>
            <span className="ml-1.5 mt-0.5 text-[9px] font-bold uppercase tracking-wide text-lime">
              admin
            </span>
          </div>
          <button
            type="button"
            onClick={signOut}
            aria-label="Cerrar sesión"
            className="flex size-11 items-center justify-center rounded-full border border-hairline bg-surface text-muted transition-colors hover:text-ink"
          >
            <LogOut className="size-4.5" />
          </button>
        </div>
      </header>

      <aside className="hidden w-60 shrink-0 flex-col border-r border-hairline bg-surface lg:flex">
        <div className="px-6 py-5">
          <span className="font-display text-2xl font-bold tracking-tight">korttes</span>
          <span className="ml-1.5 align-top text-[10px] font-bold uppercase text-lime">admin</span>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3">
          {NAV.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: to === '/superadmin' }}
              className="flex items-center gap-3 rounded-chip px-3 py-2.5 text-sm font-medium text-muted hover:bg-paper-soft hover:text-ink"
              activeProps={{ className: cn('bg-ink text-surface hover:bg-ink hover:text-surface') }}
            >
              <Icon className="size-4.5" />
              {label}
            </Link>
          ))}
        </nav>
        <button
          type="button"
          onClick={signOut}
          className="m-3 flex items-center gap-2 rounded-chip px-3 py-2.5 text-sm font-medium text-muted hover:bg-paper-soft hover:text-ink"
        >
          <LogOut className="size-4.5" />
          Cerrar sesión
        </button>
      </aside>
      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-screen-2xl px-4 pt-5 pb-[calc(env(safe-area-inset-bottom)+6.5rem)] sm:px-6 sm:pt-6 lg:px-8 lg:py-7">
          <Outlet />
        </div>
      </main>

      <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-50 px-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[calc(env(safe-area-inset-bottom)+0.5rem)] lg:hidden">
        <div className="liquid-nav pointer-events-auto relative mx-auto flex max-w-md overflow-hidden rounded-[26px]">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/55 to-transparent"
          />
          {NAV.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: to === '/superadmin' }}
              className="relative flex min-w-0 flex-1 flex-col items-center"
            >
              {({ isActive }) => (
                <span className="relative flex w-full flex-col items-center gap-1 py-2.5">
                  {isActive ? (
                    <motion.span
                      layoutId="superadmin-nav-bubble"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-x-1.5 inset-y-1 rounded-[18px] bg-lime/35 shadow-[inset_0_1px_1px_rgba(255,255,255,0.85),0_2px_8px_-2px_rgba(15,18,20,0.18)] ring-1 ring-inset ring-white/40"
                    />
                  ) : null}
                  <Icon
                    className={cn(
                      'relative z-10 size-5 transition-colors',
                      isActive ? 'text-ink' : 'text-muted',
                    )}
                  />
                  <span
                    className={cn(
                      'relative z-10 max-w-full truncate px-0.5 text-[10px] font-semibold tracking-tight transition-colors min-[390px]:text-[11px]',
                      isActive ? 'text-ink' : 'text-muted',
                    )}
                  >
                    {label}
                  </span>
                </span>
              )}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
