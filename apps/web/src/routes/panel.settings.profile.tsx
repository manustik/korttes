import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Copy } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from '@/components/panel/settings-header';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { PageLoader } from '@/components/ui/spinner';
import { ApiError, adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';
import type { Salon } from '@/lib/types';

export const Route = createFileRoute('/panel/settings/profile')({
  component: ProfilePage,
});

function ProfilePage() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: () => adminApi<{ salon: Salon }>('/me'),
  });

  const [form, setForm] = useState({ name: '', slug: '', address: '', phone: '' });
  const salon = meQuery.data?.salon;

  useEffect(() => {
    if (salon) {
      setForm({
        name: salon.name,
        slug: salon.slug,
        address: salon.address ?? '',
        phone: salon.phone ?? '',
      });
    }
  }, [salon]);

  const saveMutation = useMutation({
    mutationFn: () =>
      adminApi('/salon', {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name.trim(),
          slug: form.slug.trim(),
          address: form.address.trim() || null,
          phone: form.phone.trim() || null,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me'] });
      toast.success(tx('Cambios guardados'));
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError && err.message === 'slug_taken'
          ? tx('Este enlace ya está cogido')
          : tx('No se ha podido guardar'),
      );
    },
  });

  if (!salon) {
    return (
      <main className="safe-top px-5">
        <SettingsHeader title={t('Perfil')} />
        <PageLoader />
      </main>
    );
  }

  const publicUrl = `${window.location.origin}/${form.slug}`;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    saveMutation.mutate();
  }

  return (
    <main className="safe-top px-5">
      <SettingsHeader title={t('Perfil')} />

      <div className="mb-5 rounded-card border border-lime/50 bg-lime/10 p-4">
        <p className="text-xs font-semibold tracking-wide text-ink uppercase">
          {t('Enlace público')}
        </p>
        <p className="mt-1 text-xs text-muted">{t('Comparte este enlace con tus clientes')}</p>
        <div className="mt-2.5 flex items-center gap-2">
          <code className="flex-1 truncate rounded-lg bg-surface px-3 py-2 text-sm">
            {publicUrl}
          </code>
          <Button
            variant="outline"
            size="sm"
            className="bg-surface"
            onClick={async () => {
              await navigator.clipboard.writeText(publicUrl);
              toast.success(tx('Enlace copiado'));
            }}
          >
            <Copy className="size-4" />
          </Button>
        </div>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-4 pb-8">
        <Field
          label={t('Nombre de la peluquería')}
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <Field label={t('Enlace público')}>
          <Input
            value={form.slug}
            onChange={(e) =>
              setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })
            }
          />
        </Field>
        <Field
          label={t('Dirección')}
          value={form.address}
          onChange={(e) => setForm({ ...form, address: e.target.value })}
        />
        <Field
          label={t('Teléfono')}
          type="tel"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
        />
        <Button type="submit" size="lg" disabled={saveMutation.isPending} className="mt-2">
          {saveMutation.isPending ? t('Guardando…') : t('Guardar')}
        </Button>
      </form>
    </main>
  );
}
