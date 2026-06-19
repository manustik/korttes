import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from '@/components/panel/settings-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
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

  const stylistsQuery = useQuery({
    queryKey: ['stylists'],
    queryFn: () => adminApi<{ stylists: Stylist[] }>('/stylists'),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['stylists'] });
  const onError = () => toast.error(tx('No s’ha pogut desar'));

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

  const stylists = stylistsQuery.data?.stylists ?? [];

  return (
    <main className="safe-top px-5 pb-8">
      <SettingsHeader title={t('Equip')} />

      <form onSubmit={onAdd} className="mb-4 flex gap-2">
        <Input
          placeholder={t('Nom')}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <Button
          type="submit"
          disabled={!newName.trim() || addMutation.isPending}
          className="h-12 shrink-0"
        >
          <Plus className="size-4" />
          {t('Afegeix')}
        </Button>
      </form>

      {stylistsQuery.isLoading ? (
        <PageLoader />
      ) : stylists.length === 0 ? (
        <p className="rounded-card border border-dashed border-hairline py-10 text-center text-[15px] text-muted">
          {t('Encara no tens equip')}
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
                <p className="text-xs text-muted">{s.isActive ? t('Actiu') : t('Inactiu')}</p>
              </div>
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
                aria-label={t('Elimina')}
                onClick={() => {
                  if (window.confirm(`${t('Elimina')}: ${s.name}?`)) deleteMutation.mutate(s.id);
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
