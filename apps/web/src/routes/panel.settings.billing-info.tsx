import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { type FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from '@/components/panel/settings-header';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { tx } from '@/lib/i18n-core';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/panel/settings/billing-info')({
  component: BillingInfoPage,
});

interface BillingInfo {
  billingCountry: 'AD' | 'ES';
  billingName: string | null;
  billingTaxId: string | null;
  billingParish: string | null;
  billingAddress: string | null;
  billingCity: string | null;
  billingZip: string | null;
}

const PARISHES = [
  'Andorra la Vella',
  'Escaldes-Engordany',
  'Encamp',
  'La Massana',
  'Ordino',
  'Sant Julià de Lòria',
  'Canillo',
];

function BillingInfoPage() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['billing-info'],
    queryFn: () => adminApi<BillingInfo>('/billing-info'),
  });

  const [form, setForm] = useState({
    billingCountry: 'AD' as 'AD' | 'ES',
    billingName: '',
    billingTaxId: '',
    billingParish: '',
    billingAddress: '',
    billingCity: '',
    billingZip: '',
  });

  useEffect(() => {
    const d = query.data;
    if (d) {
      setForm({
        billingCountry: d.billingCountry,
        billingName: d.billingName ?? '',
        billingTaxId: d.billingTaxId ?? '',
        billingParish: d.billingParish ?? '',
        billingAddress: d.billingAddress ?? '',
        billingCity: d.billingCity ?? '',
        billingZip: d.billingZip ?? '',
      });
    }
  }, [query.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      adminApi('/billing-info', {
        method: 'PUT',
        body: JSON.stringify({
          billingCountry: form.billingCountry,
          billingName: form.billingName.trim() || null,
          billingTaxId: form.billingTaxId.trim() || null,
          billingParish: form.billingParish?.trim() || null,
          billingAddress: form.billingAddress.trim() || null,
          billingCity: form.billingCity.trim() || null,
          billingZip: form.billingZip.trim() || null,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['billing-info'] });
      toast.success(tx('Cambios guardados'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  if (query.isLoading) {
    return (
      <main className="safe-top px-5">
        <SettingsHeader title={t('Datos de facturación')} back="/panel/settings/billing" />
        <PageLoader />
      </main>
    );
  }

  const isAD = form.billingCountry === 'AD';
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    saveMutation.mutate();
  }

  return (
    <main className="safe-top px-5">
      <SettingsHeader title={t('Datos de facturación')} back="/panel/settings/billing" />
      <p className="mb-4 text-sm text-muted">{t('Aparecerán en tus facturas.')}</p>

      <form onSubmit={onSubmit} className="flex flex-col gap-4 pb-8">
        {/* Country selector — drives which fiscal fields apply. */}
        <div className="flex rounded-full border border-hairline p-0.5 text-sm font-semibold">
          {(['AD', 'ES'] as const).map((country) => (
            <button
              key={country}
              type="button"
              onClick={() => setForm({ ...form, billingCountry: country })}
              className={cn(
                'flex-1 rounded-full py-2 transition-colors',
                form.billingCountry === country ? 'bg-ink text-paper' : 'text-muted',
              )}
            >
              {country === 'AD' ? t('Andorra') : t('España')}
            </button>
          ))}
        </div>

        <Field
          label={t('Nombre o razón social')}
          value={form.billingName ?? ''}
          onChange={(e) => setForm({ ...form, billingName: e.target.value })}
        />
        <Field
          label={isAD ? t('NRT') : t('NIF / CIF')}
          value={form.billingTaxId ?? ''}
          onChange={(e) => setForm({ ...form, billingTaxId: e.target.value })}
        />

        {isAD ? (
          <Field label={t('Parròquia')}>
            <select
              className="h-12 w-full rounded-chip border border-hairline bg-surface px-3 text-[15px] outline-none focus:border-ink"
              value={form.billingParish ?? ''}
              onChange={(e) => setForm({ ...form, billingParish: e.target.value })}
            >
              <option value="">{t('Selecciona…')}</option>
              {PARISHES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <Field
            label={t('Provincia')}
            value={form.billingParish ?? ''}
            onChange={(e) => setForm({ ...form, billingParish: e.target.value })}
          />
        )}

        <Field
          label={t('Dirección')}
          value={form.billingAddress ?? ''}
          onChange={(e) => setForm({ ...form, billingAddress: e.target.value })}
        />
        <div className="flex gap-3">
          <div className="flex-1">
            <Field
              label={t('Ciudad')}
              value={form.billingCity ?? ''}
              onChange={(e) => setForm({ ...form, billingCity: e.target.value })}
            />
          </div>
          <div className="w-28">
            <Field label={t('Código postal')}>
              <Input
                value={form.billingZip ?? ''}
                onChange={(e) => setForm({ ...form, billingZip: e.target.value })}
              />
            </Field>
          </div>
        </div>

        <Button type="submit" size="lg" disabled={saveMutation.isPending} className="mt-2">
          {saveMutation.isPending ? t('Guardando…') : t('Guardar')}
        </Button>
      </form>
    </main>
  );
}
