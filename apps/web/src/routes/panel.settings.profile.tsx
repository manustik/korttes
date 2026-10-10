import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Copy, ImagePlus } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { usePlan } from '@/components/panel/plan';
import { SettingsHeader } from '@/components/panel/settings-header';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { PageLoader } from '@/components/ui/spinner';
import { ApiError, adminApi, adminUpload } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';
import type { Salon } from '@/lib/types';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/panel/settings/profile')({
  component: ProfilePage,
});

function ProfilePage() {
  const { t } = useI18n();
  const plan = usePlan();
  const isPro = plan.data?.plan === 'pro';
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const qrRef = useRef<HTMLDivElement>(null);
  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: () => adminApi<{ salon: Salon }>('/me'),
  });

  const [form, setForm] = useState({
    name: '',
    slug: '',
    address: '',
    phone: '',
    instagram: '',
    publicNotice: '',
    googleReviewUrl: '',
    isPublic: true,
  });
  const salon = meQuery.data?.salon;

  useEffect(() => {
    if (salon) {
      setForm({
        name: salon.name,
        slug: salon.slug,
        address: salon.address ?? '',
        phone: salon.phone ?? '',
        instagram: salon.instagram ?? '',
        publicNotice: salon.publicNotice ?? '',
        googleReviewUrl: salon.googleReviewUrl ?? '',
        isPublic: salon.isPublic,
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
          instagram: form.instagram.trim() || null,
          publicNotice: form.publicNotice.trim() || null,
          ...(isPro ? { googleReviewUrl: form.googleReviewUrl.trim() || null } : {}),
          isPublic: form.isPublic,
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

  const logoMutation = useMutation({
    mutationFn: (file: File) => adminUpload<{ salon: Salon }>('/logo', file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me'] });
      toast.success(tx('Logo actualizado'));
    },
    onError: () => toast.error(tx('No se ha podido subir el logo')),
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
  function onPickLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) logoMutation.mutate(file);
    e.target.value = '';
  }
  function downloadQr() {
    const canvas = qrRef.current?.querySelector('canvas');
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${form.slug}-qr.png`;
    a.click();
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
        <div className="mt-3 border-t border-lime/40 pt-3">
          <p className="text-sm font-semibold">{t('Reservas desde Google')}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {t(
              'Añade este mismo enlace como enlace de citas en tu Perfil de Empresa de Google. Los clientes llegarán directamente a tu agenda.',
            )}
          </p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {/* Logo */}
        <div>
          <p className="mb-1.5 text-sm font-medium">{t('Logo')}</p>
          <div className="flex items-center gap-3">
            <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-card border border-hairline bg-surface">
              {salon.logoUrl ? (
                <img src={salon.logoUrl} alt="" className="size-full object-cover" />
              ) : (
                <ImagePlus className="size-5 text-muted" />
              )}
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={logoMutation.isPending}
              onClick={() => fileRef.current?.click()}
            >
              {logoMutation.isPending
                ? t('Subiendo…')
                : salon.logoUrl
                  ? t('Cambiar')
                  : t('Subir logo')}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={onPickLogo}
            />
          </div>
        </div>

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

        {/* Instagram */}
        <Field label={t('Instagram')}>
          <div className="flex h-12 items-center rounded-chip border border-hairline bg-surface px-3 focus-within:border-ink">
            <span className="text-muted">@</span>
            <input
              className="h-full w-full bg-transparent pl-1 text-[15px] outline-none"
              placeholder="tupeluqueria"
              value={form.instagram}
              onChange={(e) =>
                setForm({ ...form, instagram: e.target.value.replace(/[^a-zA-Z0-9._]/g, '') })
              }
            />
          </div>
        </Field>

        {isPro && (
          <Field
            label={t('Enlace de reseñas de Google')}
            type="url"
            placeholder="https://g.page/..."
            value={form.googleReviewUrl}
            onChange={(e) => setForm({ ...form, googleReviewUrl: e.target.value })}
          />
        )}

        {/* Public notice */}
        <Field label={t('Aviso para clientes')}>
          <textarea
            className="min-h-20 w-full rounded-chip border border-hairline bg-surface px-3 py-2.5 text-[15px] outline-none focus:border-ink"
            maxLength={280}
            placeholder={t('Ej. No disponemos de datáfono')}
            value={form.publicNotice}
            onChange={(e) => setForm({ ...form, publicNotice: e.target.value })}
          />
        </Field>

        {/* Visibility */}
        <div className="flex items-center justify-between gap-3 rounded-card border border-hairline bg-surface px-4 py-3">
          <div>
            <p className="text-[15px] font-medium">{t('Visible para clientes')}</p>
            <p className="text-xs text-muted">
              {t('Si lo desactivas, tu página pública deja de ser accesible')}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={form.isPublic}
            onClick={() => setForm({ ...form, isPublic: !form.isPublic })}
            className={cn(
              'relative h-7 w-12 shrink-0 rounded-full transition-colors',
              form.isPublic ? 'bg-lime' : 'bg-line',
            )}
          >
            <span
              className={cn(
                'absolute top-1 size-5 rounded-full shadow transition-all',
                form.isPublic ? 'left-6 bg-ink' : 'left-1 bg-white',
              )}
            />
          </button>
        </div>

        <Button type="submit" size="lg" disabled={saveMutation.isPending} className="mt-2">
          {saveMutation.isPending ? t('Guardando…') : t('Guardar')}
        </Button>
      </form>

      {/* QR code */}
      <div className="my-6 rounded-card border border-hairline bg-surface p-5">
        <p className="text-sm font-medium">{t('Código QR')}</p>
        <p className="mt-0.5 text-xs text-muted">
          {t('Imprímelo en tu local para que reserven al instante')}
        </p>
        <div ref={qrRef} className="mt-3 flex justify-center rounded-card bg-white p-4">
          <QRCodeCanvas value={publicUrl} size={168} />
        </div>
        <Button type="button" variant="outline" className="mt-3 w-full" onClick={downloadQr}>
          {t('Descargar QR')}
        </Button>
      </div>
    </main>
  );
}
