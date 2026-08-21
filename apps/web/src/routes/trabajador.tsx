import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { CircleUserRound, Copy, LogOut } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { LangToggle } from '@/components/ui/lang-toggle';
import { PageLoader } from '@/components/ui/spinner';
import { ApiError, workerApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import { supabase } from '@/lib/supabase';
import { formatTime } from '@/lib/utils';

interface WorkerMe {
  worker: { id: string; uid: string; name: string | null; photoUrl: string | null };
  salons: { stylistId: string; salonName: string; salonSlug: string; isActive: boolean }[];
}
interface WorkerBooking {
  id: string;
  startsAt: string;
  endsAt: string;
  status: 'confirmed' | 'cancelled' | 'no_show';
  customerName: string;
  salonName: string;
  salonTimezone: string;
  serviceName: string;
}

export const Route = createFileRoute('/trabajador')({
  validateSearch: (s: Record<string, unknown>): { invite?: string } => ({
    ...(typeof s.invite === 'string' ? { invite: s.invite } : {}),
  }),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: '/login', search: { next: '/trabajador' } });
  },
  component: WorkerPage,
});

function WorkerPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { invite } = Route.useSearch();

  const me = useQuery({ queryKey: ['worker-me'], queryFn: () => workerApi<WorkerMe>('/me') });
  const bookingsQuery = useQuery({
    queryKey: ['worker-bookings'],
    queryFn: () => workerApi<{ bookings: WorkerBooking[] }>('/bookings'),
  });

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  useEffect(() => {
    if (me.data?.worker.name) setName(me.data.worker.name);
  }, [me.data]);

  const join = useMutation({
    mutationFn: (c: string) =>
      workerApi<{ salonName: string }>('/join', {
        method: 'POST',
        body: JSON.stringify({ code: c }),
      }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['worker-me'] });
      setCode('');
      toast.success(`${tx('Te has unido a')} ${res.salonName}`);
    },
    onError: (err) =>
      toast.error(
        err instanceof ApiError && err.status === 404
          ? tx('Código no válido')
          : tx('Ha habido un error'),
      ),
  });

  // Auto-join when arriving via an invitation link, then clean the URL.
  useEffect(() => {
    if (invite) {
      join.mutate(invite);
      navigate({ to: '/trabajador', search: {}, replace: true });
    }
  }, [invite, join.mutate, navigate]);

  const saveName = useMutation({
    mutationFn: () =>
      workerApi('/me', { method: 'PATCH', body: JSON.stringify({ name: name.trim() }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['worker-me'] });
      toast.success(tx('Cambios guardados'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: '/' });
  }

  function onJoin(e: FormEvent) {
    e.preventDefault();
    if (code.trim()) join.mutate(code.trim());
  }

  if (me.isLoading) return <PageLoader />;
  const w = me.data;
  if (!w) return null;

  const now = Date.now();
  const upcoming = (bookingsQuery.data?.bookings ?? [])
    .filter((b) => b.status === 'confirmed' && new Date(b.startsAt).getTime() >= now)
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());

  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-svh w-full flex-col px-5 md:max-w-md">
      <header className="flex items-center justify-between py-4">
        <h1 className="font-display text-2xl font-bold tracking-tight">korttes</h1>
        <div className="flex items-center gap-2">
          <LangToggle />
          <Link
            to="/cuenta"
            aria-label={t('Cuenta y privacidad')}
            className="flex size-9 items-center justify-center rounded-full border border-hairline text-muted hover:bg-paper-soft"
          >
            <CircleUserRound className="size-4" />
          </Link>
          <button
            type="button"
            onClick={signOut}
            aria-label={t('Cerrar sesión')}
            className="flex size-9 items-center justify-center rounded-full border border-hairline text-muted hover:bg-paper-soft"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </header>

      {/* UID */}
      <div className="rounded-card border border-hairline bg-surface p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t('Mi código')}</p>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(w.worker.uid);
            toast.success(tx('Copiado'));
          }}
          className="mt-1 flex items-center gap-2"
        >
          <span className="font-display text-3xl font-bold tracking-[0.2em]">{w.worker.uid}</span>
          <Copy className="size-4 text-muted" />
        </button>
        <p className="mt-1 text-sm text-muted">
          {t('Comparte este código para que un salón te añada')}
        </p>
      </div>

      {/* salons */}
      <h2 className="mt-6 mb-2 font-display text-lg font-bold">{t('Mis salones')}</h2>
      {w.salons.length === 0 ? (
        <p className="text-[15px] text-muted">{t('Aún no estás en ningún salón')}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {w.salons.map((s) => (
            <div
              key={s.stylistId}
              className="flex items-center justify-between rounded-card border border-hairline bg-surface p-3"
            >
              <span className="text-[15px] font-medium">{s.salonName}</span>
              {!s.isActive ? <span className="text-sm text-muted">{t('Inactivo')}</span> : null}
            </div>
          ))}
        </div>
      )}

      {/* join by invite code */}
      <form onSubmit={onJoin} className="mt-4 flex gap-2">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={t('Código de invitación')}
          className="h-11 min-w-0 flex-1 rounded-chip border border-hairline bg-surface px-3 text-sm outline-none focus:border-ink"
        />
        <Button
          type="submit"
          size="sm"
          variant="outline"
          className="shrink-0"
          disabled={join.isPending}
        >
          {t('Unirme')}
        </Button>
      </form>

      {/* agenda */}
      <h2 className="mt-6 mb-2 font-display text-lg font-bold">{t('Mi agenda')}</h2>
      {upcoming.length === 0 ? (
        <p className="text-[15px] text-muted">{t('Sin citas')}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {upcoming.map((b) => (
            <div key={b.id} className="rounded-card border border-hairline bg-surface p-3">
              <div className="flex items-center justify-between">
                <span className="font-display text-lg font-bold tabular-nums">
                  {new Intl.DateTimeFormat(currentLocale(), {
                    day: 'numeric',
                    month: 'short',
                  }).format(new Date(b.startsAt))}
                  {' · '}
                  {formatTime(b.startsAt, b.salonTimezone)}
                </span>
                <span className="text-sm text-muted">{b.salonName}</span>
              </div>
              <p className="mt-0.5 text-sm text-muted">
                {b.customerName} · {b.serviceName}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* profile */}
      <h2 className="mt-6 mb-2 font-display text-lg font-bold">{t('Mi perfil')}</h2>
      <div className="flex flex-col gap-2 pb-8">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('Nombre')}
          className="h-12 w-full rounded-xl border border-hairline bg-surface px-3 text-[15px] outline-none focus:border-ink"
        />
        <Button
          size="sm"
          variant="outline"
          disabled={saveName.isPending}
          onClick={() => saveName.mutate()}
        >
          {t('Guardar')}
        </Button>
      </div>
    </main>
  );
}
