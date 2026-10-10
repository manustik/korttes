import { FREE_MONTHLY_BOOKING_LIMIT, PRO_PRICE_CENTS, type SalonPlan } from '@korttes/shared';
import { useId } from 'react';
import { useI18n } from '@/lib/i18n';
import { cn, formatPrice } from '@/lib/utils';

export function PlanSelector({
  value,
  onChange,
  disabled = false,
}: {
  value: SalonPlan;
  onChange: (value: SalonPlan) => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const name = useId();
  return (
    <fieldset disabled={disabled} className="my-6 min-w-0">
      <legend className="mb-3 font-semibold">{t('Elige cómo empezar')}</legend>
      <div className="flex flex-col gap-2">
        {(['free', 'pro'] as const).map((plan) => (
          <label
            key={plan}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-card border p-4 transition-colors',
              value === plan ? 'border-ink bg-lime/10' : 'border-hairline bg-surface',
              disabled && 'cursor-wait opacity-60',
            )}
          >
            <input
              type="radio"
              name={name}
              value={plan}
              checked={value === plan}
              onChange={() => onChange(plan)}
              className="mt-1 size-4 shrink-0 accent-ink"
            />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 font-semibold">
                <span>{plan === 'free' ? t('Gratis') : 'Korttes Pro'}</span>
                <span>
                  {formatPrice(plan === 'free' ? 0 : PRO_PRICE_CENTS)}
                  {t('/mes')}
                </span>
              </span>
              <span className="mt-1 block text-sm text-muted">
                {plan === 'free'
                  ? `${t('1 profesional')} · ${FREE_MONTHLY_BOOKING_LIMIT} ${t('citas al mes')} · ${t('Sin tarjeta')}`
                  : t('Citas ilimitadas, equipo y herramientas avanzadas.')}
              </span>
            </span>
          </label>
        ))}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        {t(
          value === 'free'
            ? 'Sin límite de tiempo. Puedes pasar a Pro cuando quieras.'
            : 'Primero configura tu negocio. Después podrás aplicar un código y confirmar la suscripción en Stripe. No se cobrará nada al registrarte.',
        )}
      </p>
    </fieldset>
  );
}
