import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Clock, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from '@/components/panel/settings-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { PageLoader } from '@/components/ui/spinner';
import { ApiError, adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';
import type { Stylist } from '@/lib/types';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/panel/settings/stylists')({
  component: StylistsPage,
});

function StylistsPage() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [newName, setNewName] = useState('');
  const [uid, setUid] = useState('');

  const stylistsQuery = useQuery({
    queryKey: ['stylists'],
    queryFn: () => adminApi<{ stylists: Stylist[] }>('/stylists'),
  });
  const inviteQuery = useQuery({
    queryKey: ['worker-invite'],
    queryFn: () => adminApi<{ code: string }>('/worker-invite'),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['stylists'] });
  const onError = () => toast.error(tx('No se ha podido guardar'));

  const addByUid = useMutation({
    mutationFn: (code: string) =>
      adminApi('/stylists/by-uid', { method: 'POST', body: JSON.stringify({ uid: code }) }),
    onSuccess: () => {
      setUid('');
      invalidate();
      toast.success(tx('Añadido al equipo'));
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 404) toast.error(tx('UID no encontrado'));
      else if (err instanceof ApiError && err.status === 409)
        toast.error(tx('Ya está en tu equipo'));
      else onError();
    },
  });

  const inviteLink = inviteQuery.data
    ? `${window.location.origin}/trabajador?invite=${inviteQuery.data.code}`
    : null;
  function copyInvite() {
    if (inviteLink) {
      navigator.clipboard?.writeText(inviteLink);
      toast.success(tx('Enlace copiado'));
    }
  }

  const addMutation = useMutation({
    mutationFn: (name: string) =>
      adminApi('/stylists', { method: 'POST', body: JSON.stringify({ name }) }),
    onSuccess: () => {
      setNewName('');
      invalidate();
    },
    onError,
  });

  const toggleMutation = useMutation({
    mutationFn: (s: Stylist) =>
      adminApi(`/stylists/${s.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !s.isActive }),
      }),
    onSuccess: invalidate,
    onError,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminApi(`/stylists/${id}`, { method: 'DELETE' }),
    onSuccess: invalidate,
    onError,
  });

  function onAdd(e: FormEvent) {
    e.preventDefault();
    if (newName.trim()) addMutation.mutate(newName.trim());
  }
  function onAddUid(e: FormEvent) {
    e.preventDefault();
    if (uid.trim()) addByUid.mutate(uid.trim().toUpperCase());
  }

  const stylists = stylistsQuery.data?.stylists ?? [];

  return (
    <main className="safe-top px-5 pb-8">
      <SettingsHeader title={t('Equipo')} />

      <form onSubmit={onAdd} className="mb-3 flex gap-2">
        <Input
          placeholder={t('Nombre')}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <Button
          type="submit"
          disabled={!newName.trim() || addMutation.isPending}
          className="h-12 shrink-0"
        >
          <Plus className="size-4" />
          {t('Añadir')}
        </Button>
      </form>

      {/* Add a worker that already has a korttes account, by their UID. */}
      <form onSubmit={onAddUid} className="mb-3 flex gap-2">
        <Input
          placeholder={t('Código del trabajador (UID)')}
          value={uid}
          onChange={(e) => setUid(e.target.value.toUpperCase())}
        />
        <Button
          type="submit"
          variant="outline"
          disabled={!uid.trim() || addByUid.isPending}
          className="h-12 shrink-0"
        >
          {t('Añadir')}
        </Button>
      </form>

      {/* Invitation link for a worker who doesn't have an account yet. */}
      <div className="mb-5 rounded-card border border-hairline bg-surface p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">
          {t('Enlace de invitación')}
        </p>
        <p className="mb-2 mt-0.5 text-sm text-muted">
          {t('Envíaselo a un trabajador para que se una a tu equipo.')}
        </p>
        <button
          type="button"
          onClick={copyInvite}
          className="flex w-full items-center justify-between gap-2 rounded-chip border border-hairline px-3 py-2 text-left"
        >
          <span className="truncate text-sm text-muted">{inviteLink ?? '…'}</span>
          <span className="shrink-0 text-sm font-semibold text-ink">{t('Copiar')}</span>
        </button>
      </div>

      {stylistsQuery.isLoading ? (
        <PageLoader />
      ) : stylists.length === 0 ? (
        <p className="rounded-card border border-dashed border-hairline py-10 text-center text-[15px] text-muted">
          {t('Aún no tienes equipo')}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-surface">
          {stylists.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-4 py-3">
              <span
                className={cn(
                  'flex size-9 items-center justify-center rounded-full font-display text-lg',
                  s.isActive ? 'bg-lime/20 text-ink' : 'bg-line text-muted',
                )}
              >
                {s.name.charAt(0).toUpperCase()}
              </span>
              <div className="flex-1">
                <p className={cn('text-[15px] font-medium', !s.isActive && 'text-muted')}>
                  {s.name}
                </p>
                <p className="text-xs text-muted">{s.isActive ? t('Activo') : t('Inactivo')}</p>
              </div>
              <Link
                to="/panel/settings/stylists/$id/hours"
                params={{ id: s.id }}
                aria-label={t('Horario')}
                className="flex size-10 items-center justify-center rounded-full text-muted hover:bg-paper-soft hover:text-ink"
              >
                <Clock className="size-4" />
              </Link>
              <button
                type="button"
                role="switch"
                aria-checked={s.isActive}
                onClick={() => toggleMutation.mutate(s)}
                className={cn(
                  'relative h-7 w-12 rounded-full transition-colors',
                  s.isActive ? 'bg-lime' : 'bg-line',
                )}
              >
                <span
                  className={cn(
                    'absolute top-1 size-5 rounded-full shadow transition-all',
                    s.isActive ? 'left-6 bg-ink' : 'left-1 bg-white',
                  )}
                />
              </button>
              <button
                type="button"
                aria-label={t('Eliminar')}
                onClick={() => {
                  if (window.confirm(`${t('Eliminar')}: ${s.name}?`)) deleteMutation.mutate(s.id);
                }}
                className="flex size-10 items-center justify-center rounded-full text-muted hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
