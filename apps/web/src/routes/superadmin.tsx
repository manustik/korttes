import { createFileRoute, Link, Outlet, redirect, useNavigate } from '@tanstack/react-router';
import { BarChart3, CreditCard, LogOut, MessageSquare, Store, Ticket } from 'lucide-react';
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
  { to: '/superadmin/sms', label: 'SMS', icon: MessageSquare },
  { to: '/superadmin/descuentos', label: 'Descuentos', icon: Ticket },
] as const;

function SuperadminLayout() {
  const navigate = useNavigate();
  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: '/login' });
  }
  return (
    <div className="flex min-h-svh bg-paper">
      <aside className="flex w-60 shrink-0 flex-col border-r border-hairline bg-surface">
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
        <div className="mx-auto max-w-screen-2xl px-8 py-7">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
