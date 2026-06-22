import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  defaultWeekDraft,
  WeekHoursEditor,
  weekDraftToDays,
} from '@/components/panel/week-hours-editor';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { ApiError, adminApi, clearMeCache, getMe } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale } from '@/lib/i18n-core';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/onboarding')({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: '/login' });
    const { salon } = await getMe();
    if (salon) throw redirect({ to: '/panel' });
  },
  component: OnboardingPage,
});

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

const STEPS = 3;

function OnboardingPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [week, setWeek] = useState(defaultWeekDraft());
  const [stylistName, setStylistName] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [serviceDuration, setServiceDuration] = useState(30);
  const [servicePrice, setServicePrice] = useState('18');

  const canNext =
    step === 0
      ? name.trim().length >= 2 && slug.length >= 3
      : step === 1
        ? weekDraftToDays(week).length > 0
        : stylistName.trim().length >= 1 && serviceName.trim().length >= 2;

  async function finish() {
    setBusy(true);
    try {
      await adminApi('/salon', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          slug,
          address: address.trim() || null,
          phone: phone.trim() || null,
        }),
      });
      await adminApi('/opening-hours', {
        method: 'PUT',
        body: JSON.stringify(weekDraftToDays(week)),
      });
      await adminApi('/stylists', {
        method: 'POST',
        body: JSON.stringify({ name: stylistName.trim() }),
      });
      await adminApi('/services', {
        method: 'POST',
        body: JSON.stringify({
          name: serviceName.trim(),
          durationMinutes: serviceDuration,
          priceCents: Math.round(Number(servicePrice.replace(',', '.')) * 100),
        }),
      });
      clearMeCache(); // salon now exists — invalidate the cached /me
      navigate({ to: '/activate' }); // pay to activate before the panel unlocks
    } catch (err) {
      if (err instanceof ApiError && err.message === 'slug_taken') {
        toast.error(t('Este enlace ya está cogido'));
        setStep(0);
      } else {
        toast.error(t('Ha habido un error'));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="safe-top mx-auto flex min-h-svh w-full md:max-w-md flex-col px-6">
      <header className="flex items-center justify-between py-5">
        <span className="font-display text-2xl font-bold tracking-tight">korttes</span>
        <div className="flex items-center gap-1.5">
          {Array.from({ length: STEPS }, (_, i) => (
            <span
              key={`dot-${
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length dots
                i
              }`}
              className={cn(
                'h-1.5 rounded-full transition-all duration-300',
                i === step ? 'w-6 bg-lime' : 'w-1.5 bg-hairline',
              )}
            />
          ))}
        </div>
      </header>

      <AnimatePresence mode="wait">
        <motion.section
          key={step}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.25 }}
          className="flex flex-1 flex-col gap-5 py-4"
        >
          {step === 0 ? (
            <>
              <h1 className="font-display text-3xl font-bold uppercase tracking-tight">
                {t('Tu peluquería')}
              </h1>
              <Field
                label={t('Nombre de la peluquería')}
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!slugTouched) setSlug(slugify(e.target.value));
                }}
              />
              <Field
                label={t('Enlace público')}
                hint={`${window.location.origin}/${slug || '…'} — ${t('Tus clientes reservarán aquí')}`}
              >
                <Input
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(slugify(e.target.value));
                  }}
                />
              </Field>
              <Field
                label={t('Dirección')}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
              <Field
                label={t('Teléfono')}
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </>
          ) : step === 1 ? (
            <>
              <h1 className="font-display text-3xl font-bold uppercase tracking-tight">
                {t('Horario semanal')}
              </h1>
              <WeekHoursEditor value={week} onChange={setWeek} locale={currentLocale()} />
            </>
          ) : (
            <>
              <h1 className="font-display text-3xl font-bold uppercase tracking-tight">
                {t('Equipo y servicios')}
              </h1>
              <Field
                label={t('Primer peluquero/a')}
                required
                value={stylistName}
                onChange={(e) => setStylistName(e.target.value)}
              />
              <div className="flex flex-col gap-4 rounded-card border border-hairline bg-surface p-4">
                <Field
                  label={t('Primer servicio')}
                  required
                  placeholder={t('Corte de pelo')}
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t('Duración (min)')}>
                    <select
                      value={serviceDuration}
                      onChange={(e) => setServiceDuration(Number(e.target.value))}
                      className="h-12 w-full rounded-chip border border-hairline bg-surface px-3 text-[15px] outline-none focus:border-ink"
                    >
                      {[15, 30, 45, 60, 75, 90, 120].map((m) => (
                        <option key={m} value={m}>
                          {m} {t('min')}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field
                    label={t('Precio (€)')}
                    inputMode="decimal"
                    value={servicePrice}
                    onChange={(e) => setServicePrice(e.target.value)}
                  />
                </div>
              </div>
            </>
          )}
        </motion.section>
      </AnimatePresence>

      <footer className="sticky bottom-0 flex gap-2.5 bg-paper pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        {step > 0 ? (
          <Button variant="outline" size="lg" onClick={() => setStep(step - 1)} className="flex-1">
            {t('Atrás')}
          </Button>
        ) : null}
        <Button
          size="lg"
          disabled={!canNext || busy}
          onClick={() => (step < STEPS - 1 ? setStep(step + 1) : finish())}
          className="flex-[2]"
        >
          {step < STEPS - 1
            ? t('Siguiente')
            : busy
              ? t('Configurando…')
              : t('Terminar la configuración')}
        </Button>
      </footer>
    </main>
  );
}
