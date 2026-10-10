import { onboardingSchema, parseAuthSearch, slugSchema } from '@korttes/shared';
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
import { PlanSelector } from '@/components/ui/plan-selector';
import { ApiError, adminApi, clearMeCache, getMe, hasActiveSubscription } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale } from '@/lib/i18n-core';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/onboarding')({
  validateSearch: (search: Record<string, unknown>) => ({
    plan: parseAuthSearch({ plan: search.plan }).plan ?? 'free',
  }),
  beforeLoad: async ({ search }) => {
    const { data } = await supabase.auth.getSession();
    if (!data.session)
      throw redirect({ to: '/login', search: { next: '/onboarding', plan: search.plan } });
    const { salon } = await getMe();
    if (salon)
      throw redirect({
        to:
          salon.accessSuspended || (search.plan === 'pro' && !hasActiveSubscription(salon))
            ? '/activate'
            : '/panel',
      });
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
  const { plan } = Route.useSearch();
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
  const priceCents = Math.round(Number(servicePrice.replace(',', '.')) * 100);
  const days = weekDraftToDays(week);
  const validHours = onboardingSchema.shape.openingHours.safeParse(days).success;

  const canNext =
    step === 0
      ? onboardingSchema.shape.salon.safeParse({ name, slug, address, phone }).success
      : step === 1
        ? validHours
        : onboardingSchema.shape.stylist.safeParse({ name: stylistName }).success &&
          servicePrice.trim().length > 0 &&
          onboardingSchema.shape.service.safeParse({
            name: serviceName,
            durationMinutes: serviceDuration,
            priceCents,
          }).success;

  async function finish() {
    setBusy(true);
    try {
      await adminApi('/onboarding', {
        method: 'POST',
        body: JSON.stringify({
          salon: {
            name: name.trim(),
            slug,
            address: address.trim() || null,
            phone: phone.trim() || null,
          },
          openingHours: days,
          stylist: { name: stylistName.trim() },
          service: { name: serviceName.trim(), durationMinutes: serviceDuration, priceCents },
        }),
      });
      clearMeCache(); // salon now exists — invalidate the cached /me
      navigate({ to: plan === 'pro' ? '/activate' : '/panel' });
    } catch (err) {
      if (err instanceof ApiError && err.message === 'slug_taken') {
        toast.error(t('Este enlace ya está cogido'));
        setStep(0);
      } else if (err instanceof ApiError && err.message === 'salon_already_exists') {
        // A connection drop may have hidden a successful atomic commit.
        clearMeCache();
        navigate({ to: plan === 'pro' ? '/activate' : '/panel' });
      } else {
        toast.error(
          t(
            'No se ha podido completar la configuración. Comprueba tu conexión y vuelve a intentarlo.',
          ),
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="safe-top mx-auto flex min-h-svh w-full md:max-w-md flex-col pl-[max(1.5rem,env(safe-area-inset-left))] pr-[max(1.5rem,env(safe-area-inset-right))]">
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
                maxLength={80}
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
              {slug.length >= 3 && !slugSchema.safeParse(slug).success && (
                <p role="alert" className="text-sm text-coral">
                  {t('Este enlace no está disponible. Elige otro nombre para el enlace.')}
                </p>
              )}
              <Field
                label={t('Dirección')}
                maxLength={160}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
              <Field
                label={t('Teléfono')}
                type="tel"
                maxLength={32}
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
              {!validHours && (
                <p role="alert" className="text-sm text-coral">
                  {t(
                    'Activa al menos un día y revisa que las horas de apertura, cierre y descanso estén en orden.',
                  )}
                </p>
              )}
            </>
          ) : (
            <>
              <h1 className="font-display text-3xl font-bold uppercase tracking-tight">
                {t('Equipo y servicios')}
              </h1>
              <Field
                label={t('Primer peluquero/a')}
                required
                maxLength={60}
                value={stylistName}
                onChange={(e) => setStylistName(e.target.value)}
              />
              <div className="flex flex-col gap-4 rounded-card border border-hairline bg-surface p-4">
                <Field
                  label={t('Primer servicio')}
                  required
                  maxLength={80}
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
                      {Array.from({ length: 96 }, (_, i) => (i + 1) * 5).map((m) => (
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
              <PlanSelector
                value={plan}
                disabled={busy}
                onChange={(plan) =>
                  navigate({ to: '/onboarding', search: { plan }, replace: true })
                }
              />
            </>
          )}
        </motion.section>
      </AnimatePresence>

      <footer className="sticky bottom-0 flex gap-2.5 bg-paper pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        {step > 0 ? (
          <Button
            variant="outline"
            size="lg"
            disabled={busy}
            onClick={() => setStep(step - 1)}
            className="flex-1"
          >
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
