import { useMutation, useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { BellRing, Check, ChevronLeft, MapPin } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { FaInstagram } from 'react-icons/fa';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { EnablePush } from '@/components/ui/enable-push';
import { Field } from '@/components/ui/field';
import { GoogleSignInButton } from '@/components/ui/google-signin';
import { LangToggle } from '@/components/ui/lang-toggle';
import { PageLoader, Spinner } from '@/components/ui/spinner';
import { ApiError, meApi, publicApi, publicApiMaybeAuth } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import { supabase } from '@/lib/supabase';
import type { AvailabilityResponse, PublicSalonResponse } from '@/lib/types';
import { addDays, cn, formatPrice, todayDateString } from '@/lib/utils';

export const Route = createFileRoute('/$slug')({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    service?: string;
    date?: string;
    ref?: string;
    time?: string;
    stylist?: string;
    hold?: string;
    options?: string;
  } => ({
    ...(typeof search.service === 'string' ? { service: search.service } : {}),
    ...(typeof search.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(search.date)
      ? { date: search.date }
      : {}),
    ...(typeof search.ref === 'string' ? { ref: search.ref.slice(0, 32) } : {}),
    ...(typeof search.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(search.time)
      ? { time: search.time }
      : {}),
    ...(typeof search.stylist === 'string' ? { stylist: search.stylist } : {}),
    ...(typeof search.hold === 'string' ? { hold: search.hold.slice(0, 128) } : {}),
    ...(typeof search.options === 'string' ? { options: search.options.slice(0, 500) } : {}),
  }),
  component: BookingWizardPage,
});

const STEP_TITLES = [
  'Elige un servicio',
  'Elige el día',
  'Elige profesional',
  'Elige la hora',
  'Confirma tu reserva',
] as const;

function BookingWizardPage() {
  const { slug } = Route.useParams();
  const search = Route.useSearch();
  const { t, lang } = useI18n();
  const navigate = useNavigate();

  const salonQuery = useQuery({
    queryKey: ['public-salon', slug],
    queryFn: () => publicApi<PublicSalonResponse>(`/salons/${slug}`),
    retry: false,
  });

  const [step, setStep] = useState(search.hold ? 4 : search.service ? 1 : 0);
  const [serviceId, setServiceId] = useState<string | null>(search.service ?? null);
  const [optionIds, setOptionIds] = useState<string[]>(
    search.options ? search.options.split(',').filter(Boolean) : [],
  );
  const [stylistId, setStylistId] = useState<string | null>(search.stylist ?? null);
  const [stylistChosen, setStylistChosen] = useState(Boolean(search.stylist));
  const [date, setDate] = useState(
    search.date && search.date >= todayDateString() ? search.date : todayDateString(),
  );
  const [time, setTime] = useState<string | null>(search.time ?? null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [intakeResponse, setIntakeResponse] = useState('');
  const [waitlistDateTo, setWaitlistDateTo] = useState(date);
  const [waitlistTimeFrom, setWaitlistTimeFrom] = useState('');
  const [waitlistTimeTo, setWaitlistTimeTo] = useState('');
  // Booking requires login; track the session reactively so a Google one-tap
  // at the last step swaps the login prompt for the details form in place.
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [authEmail, setAuthEmail] = useState<string | null>(null);

  useEffect(() => {
    function applySession(
      session: { user: { email?: string; user_metadata?: Record<string, unknown> } } | null,
    ) {
      setAuthed(Boolean(session));
      setAuthEmail(session?.user?.email ?? null);
      const meta = session?.user?.user_metadata;
      const fullName = (meta?.full_name ?? meta?.name) as string | undefined;
      if (fullName) setCustomerName((prev) => prev || fullName);
    }
    supabase.auth.getSession().then(({ data }) => applySession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => applySession(session));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Prefill name/phone from the saved profile so a returning customer doesn't
  // re-type them (registration only captures email — name/phone first arrive
  // with the first booking and are persisted on the customer).
  const profileQuery = useQuery({
    queryKey: ['me-profile'],
    queryFn: () => meApi<{ customer: { name: string | null; phone: string | null } }>(''),
    enabled: authed === true,
  });
  useEffect(() => {
    const c = profileQuery.data?.customer;
    if (!c) return;
    // The persisted customer profile is authoritative. OAuth metadata can be
    // stale after a customer updates their name in Korttes.
    if (c.name) setCustomerName(c.name);
    if (c.phone) setCustomerPhone(c.phone);
  }, [profileQuery.data]);

  async function switchAccount() {
    await supabase.auth.signOut();
    // onAuthStateChange flips authed to false; drop the prefilled details so the
    // next account doesn't inherit them.
    setCustomerName('');
    setCustomerPhone('');
  }

  const identityLabel = profileQuery.data?.customer?.name || customerName || authEmail || '';

  // Union availability ("any stylist"): each slot carries the ids of the
  // stylists free at that time, which drives the stylist step afterwards.
  const availabilityQuery = useQuery({
    queryKey: ['availability', slug, serviceId, optionIds, date, search.hold],
    queryFn: () =>
      publicApi<AvailabilityResponse>(
        `/salons/${slug}/availability?${new URLSearchParams({
          serviceId: serviceId ?? '',
          date,
          ...(optionIds.length ? { optionIds: optionIds.join(',') } : {}),
          ...(search.hold ? { holdToken: search.hold } : {}),
        })}`,
      ),
    enabled: Boolean(serviceId) && step >= 1,
  });

  useEffect(() => {
    if (
      !search.hold ||
      !(availabilityQuery.error instanceof ApiError) ||
      !['hold_not_found', 'hold_expired'].includes(availabilityQuery.error.message)
    ) {
      return;
    }
    toast.error(tx('El hueco reservado ha caducado. Puedes elegir otro disponible.'));
    setTime(null);
    setStylistId(null);
    setStylistChosen(false);
    setStep(1);
    navigate({
      to: '/$slug',
      params: { slug },
      search: { service: serviceId ?? undefined, date },
      replace: true,
    });
  }, [availabilityQuery.error, date, navigate, search.hold, serviceId, slug]);

  const bookMutation = useMutation({
    mutationFn: () =>
      publicApiMaybeAuth<{ booking: { id: string }; cancelToken: string }>('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          slug,
          serviceId,
          optionIds,
          stylistId,
          date,
          time,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          intakeResponse: intakeResponse.trim() || null,
          referralCode: search.ref ?? null,
          holdToken: search.hold ?? null,
          lang,
        }),
      }),
    onSuccess: ({ cancelToken }) => {
      navigate({ to: '/b/$token', params: { token: cancelToken }, search: { new: true } });
    },
    onError: (err) => {
      if (!(err instanceof ApiError)) {
        toast.error(tx('Ha habido un error'));
        return;
      }
      if (err.message === 'free_booking_limit') {
        toast.error(
          tx(
            'Este negocio ha alcanzado su límite de reservas para este mes. Prueba otra fecha o contacta con el establecimiento.',
          ),
        );
        setTime(null);
        setStep(3);
        availabilityQuery.refetch();
      } else if (err.message === 'free_professional_limit') {
        toast.error(
          tx('Este profesional no está disponible para nuevas reservas. Actualiza y elige otro.'),
        );
        salonQuery.refetch();
        setStep(2);
      } else if (err.status === 409 && err.message !== 'too_many_active') {
        if (err.message === 'stylist_daily_limit') {
          toast.error(tx('Has alcanzado el límite diario con este profesional'));
          setTime(null);
          setStylistId(null);
          setStylistChosen(false);
          setStep(2);
        } else {
          toast.error(tx('Esta hora ya no está disponible'));
          setTime(null);
          setStep(3);
          availabilityQuery.refetch();
        }
      } else if (err.status === 401) {
        // session expired between login and confirm → show the login prompt again
        setAuthed(false);
      } else if (err.status === 409) {
        toast.error(tx('Ya tienes el máximo de citas reservadas'));
      } else if (err.status === 400 && err.message === 'no_same_day') {
        toast.error(tx('Este salón no permite reservar para hoy'));
      } else if (err.status === 403) {
        toast.error(
          err.message && err.message !== 'blocked'
            ? err.message
            : tx('No puedes reservar online en este salón'),
        );
      } else {
        toast.error(tx('Ha habido un error'));
      }
    },
  });

  const waitlistMutation = useMutation({
    mutationFn: () =>
      publicApiMaybeAuth<{ existing: boolean }>('/waitlist', {
        method: 'POST',
        body: JSON.stringify({
          slug,
          serviceId,
          optionIds,
          date,
          dateTo: waitlistDateTo,
          timeFrom: waitlistTimeFrom || null,
          timeTo: waitlistTimeTo || null,
          lang,
        }),
      }),
    onSuccess: ({ existing }) => {
      toast.success(
        existing
          ? tx('Ya estabas en la lista de espera')
          : tx('Te avisaremos cuando se libere un hueco'),
      );
    },
    onError: (error) => {
      if (error instanceof ApiError && error.message === 'slots_available') {
        toast.success(tx('Se acaba de liberar un hueco'));
        availabilityQuery.refetch();
      } else if (error instanceof ApiError && error.status === 401) {
        setAuthed(false);
      } else if (error instanceof ApiError && error.message === 'too_many_waitlist_entries') {
        toast.error(tx('Ya tienes demasiadas alertas activas'));
      } else {
        toast.error(tx('No se ha podido añadir a la lista de espera'));
      }
    },
  });

  useEffect(() => {
    if (!serviceId || !salonQuery.data) return;
    const selectedService = salonQuery.data.services.find((item) => item.id === serviceId);
    if (!selectedService) {
      setServiceId(null);
      setStep(0);
      return;
    }
    if (optionIds.length === 0) {
      const defaults = selectedService.options
        .filter((option) => option.kind === 'variant' && option.isDefault)
        .map((option) => option.id);
      if (defaults.length > 0) setOptionIds(defaults);
    }
  }, [salonQuery.data, serviceId, optionIds.length]);

  if (salonQuery.isLoading) return <PageLoader />;
  if (salonQuery.isError || !salonQuery.data) {
    return (
      <main className="flex min-h-svh flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="font-display text-5xl font-bold">404</p>
        <p className="text-muted">{t('No hemos encontrado esta página')}</p>
        <Link
          to="/"
          className="mt-3 rounded-full bg-lime px-6 py-3 font-display text-sm font-bold text-ink"
        >
          {t('Volver a Korttes')}
        </Link>
      </main>
    );
  }

  const { salon, services, stylists, openingHours } = salonQuery.data;
  const service = services.find((s) => s.id === serviceId) ?? null;
  const selectedOptions = service?.options.filter((option) => optionIds.includes(option.id)) ?? [];
  const selectedVariant = selectedOptions.find((option) => option.kind === 'variant');
  const serviceNeedsVariant = Boolean(
    service?.options.some((option) => option.kind === 'variant') && !selectedVariant,
  );
  const openWeekdays = new Set(openingHours.map((h) => h.weekday));
  const closedDates = new Set(salonQuery.data.closedDates ?? []);
  const slots = availabilityQuery.data?.slots ?? [];
  const availableStylistIds = new Set(slots.flatMap((slot) => slot.stylistIds));
  const availableStylists = stylists.filter((stylist) => availableStylistIds.has(stylist.id));
  const availableTimes = stylistId
    ? slots.filter((slot) => slot.stylistIds.includes(stylistId))
    : slots;
  const selectedSlot = slots.find((slot) => slot.time === time);
  const estimatedDuration =
    availabilityQuery.data?.selection.durationMinutes ??
    (selectedVariant?.durationMinutes ?? service?.durationMinutes ?? 0) +
      selectedOptions
        .filter((option) => option.kind === 'extra')
        .reduce((sum, option) => sum + option.durationMinutes, 0);
  const estimatedPrice =
    selectedSlot?.quote?.priceCents ??
    (selectedVariant?.priceCents ?? service?.priceCents ?? 0) +
      selectedOptions
        .filter((option) => option.kind === 'extra')
        .reduce((sum, option) => sum + option.priceCents, 0);
  const needsCustomerName = customerName.trim().length < 2;
  const needsCustomerPhone = customerPhone.trim().length < 6;

  const canContinue =
    step === 0
      ? Boolean(serviceId) && !serviceNeedsVariant
      : step === 1
        ? slots.length > 0
        : step === 2
          ? stylistChosen
          : step === 3
            ? Boolean(time)
            : Boolean(authed) &&
              !profileQuery.isPending &&
              !needsCustomerName &&
              !needsCustomerPhone;

  function next() {
    if (step === 4) {
      bookMutation.mutate();
    } else {
      setStep(step + 1);
    }
  }

  return (
    <main className="safe-top mx-auto flex min-h-svh w-full md:max-w-md flex-col">
      <header className="px-5 pt-5 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {salon.logoUrl ? (
              <img
                src={salon.logoUrl}
                alt=""
                className="size-12 shrink-0 rounded-card border border-hairline object-cover"
              />
            ) : null}
            <div>
              <h1 className="font-display text-3xl font-bold uppercase tracking-tight">
                {salon.name}
              </h1>
              {salon.address ? (
                <p className="mt-1 flex items-center gap-1 text-sm text-muted">
                  <MapPin className="size-3.5" />
                  {salon.address}
                </p>
              ) : null}
              {salon.instagram ? (
                <a
                  href={`https://instagram.com/${salon.instagram}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-0.5 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"
                >
                  <FaInstagram className="size-3.5" />@{salon.instagram}
                </a>
              ) : null}
            </div>
          </div>
          <LangToggle />
        </div>
        {salon.publicNotice && step === 0 ? (
          <p className="mt-4 rounded-card border border-lime/40 bg-lime/10 px-4 py-2.5 text-sm text-ink">
            {salon.publicNotice}
          </p>
        ) : null}
        <div className="mt-4 flex items-center gap-2">
          {step > 0 ? (
            <button
              type="button"
              aria-label={t('Atrás')}
              onClick={() => setStep(step - 1)}
              className="-ml-1 flex size-8 items-center justify-center rounded-full hover:bg-paper-soft"
            >
              <ChevronLeft className="size-4.5" />
            </button>
          ) : null}
          <div className="flex flex-1 items-center gap-1.5">
            {STEP_TITLES.map((title, i) => (
              <span
                key={title}
                className={cn(
                  'h-1 flex-1 rounded-full transition-colors duration-300',
                  i <= step ? 'bg-lime' : 'bg-hairline',
                )}
              />
            ))}
          </div>
        </div>
        <h2 className="mt-3 font-display text-xl font-bold tracking-tight">
          {step === 4 && authed === false
            ? t('Inicia sesión para confirmar')
            : t(STEP_TITLES[step] ?? '')}
        </h2>
      </header>

      <AnimatePresence mode="wait">
        <motion.section
          key={step}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.22 }}
          className="flex-1 px-5 pb-36"
        >
          {step === 0 ? (
            <ul className="flex flex-col gap-2.5">
              {services.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setServiceId(s.id);
                      setOptionIds(
                        s.options
                          .filter((option) => option.kind === 'variant' && option.isDefault)
                          .map((option) => option.id),
                      );
                      setIntakeResponse('');
                      setTime(null);
                      setStylistId(null);
                      setStylistChosen(false);
                    }}
                    className={cn(
                      'flex w-full items-center justify-between rounded-card border p-4 text-left transition-all',
                      serviceId === s.id
                        ? 'border-lime bg-lime/10'
                        : 'border-hairline bg-surface hover:border-ink',
                    )}
                  >
                    {s.imageUrl ? (
                      <img
                        src={s.imageUrl}
                        alt=""
                        className="mr-3 size-14 shrink-0 rounded-xl object-cover"
                      />
                    ) : null}
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium">{s.name}</span>
                      {s.description ? (
                        <span className="line-clamp-2 text-xs text-muted">{s.description}</span>
                      ) : null}
                      <span className="text-sm text-muted">
                        {s.durationMinutes} {t('min')}
                      </span>
                    </span>
                    <span className="font-display text-xl font-bold tabular-nums">
                      {formatPrice(s.priceCents)}
                    </span>
                  </button>
                </li>
              ))}
              {service && service.options.length > 0 ? (
                <li className="mt-2 rounded-card border border-hairline bg-surface p-4">
                  <p className="font-display text-base font-bold">{t('Personaliza el servicio')}</p>
                  {service.options.some((option) => option.kind === 'variant') ? (
                    <div className="mt-3">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                        {t('Elige una variante')}
                      </p>
                      <div className="flex flex-col gap-2">
                        {service.options
                          .filter((option) => option.kind === 'variant')
                          .map((option) => (
                            <OptionRow
                              key={option.id}
                              label={option.name}
                              detail={`${option.durationMinutes} min · ${formatPrice(option.priceCents)}`}
                              selected={optionIds.includes(option.id)}
                              onClick={() =>
                                setOptionIds((current) => [
                                  ...current.filter(
                                    (id) =>
                                      !service.options.some(
                                        (candidate) =>
                                          candidate.id === id && candidate.kind === 'variant',
                                      ),
                                  ),
                                  option.id,
                                ])
                              }
                            />
                          ))}
                      </div>
                    </div>
                  ) : null}
                  {service.options.some((option) => option.kind === 'extra') ? (
                    <div className="mt-4">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                        {t('Añade extras')}
                      </p>
                      <div className="flex flex-col gap-2">
                        {service.options
                          .filter((option) => option.kind === 'extra')
                          .map((option) => (
                            <OptionRow
                              key={option.id}
                              label={option.name}
                              detail={`+${option.durationMinutes} min · +${formatPrice(option.priceCents)}`}
                              selected={optionIds.includes(option.id)}
                              onClick={() =>
                                setOptionIds((current) =>
                                  current.includes(option.id)
                                    ? current.filter((id) => id !== option.id)
                                    : [...current, option.id],
                                )
                              }
                            />
                          ))}
                      </div>
                    </div>
                  ) : null}
                </li>
              ) : null}
            </ul>
          ) : step === 1 ? (
            <div className="flex flex-col gap-5">
              <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
                {Array.from({ length: 14 }, (_, i) => addDays(todayDateString(), i)).map((d) => {
                  const dayDate = new Date(`${d}T12:00:00`);
                  const closed = !openWeekdays.has(dayDate.getDay()) || closedDates.has(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      disabled={closed}
                      onClick={() => {
                        setDate(d);
                        setTime(null);
                        setStylistId(null);
                        setStylistChosen(false);
                      }}
                      className={cn(
                        'flex w-14 shrink-0 flex-col items-center gap-0.5 rounded-2xl border py-2.5 transition-colors',
                        date === d
                          ? 'border-ink bg-ink text-surface'
                          : 'border-hairline bg-surface text-ink hover:border-ink',
                        closed && 'opacity-35',
                      )}
                    >
                      <span className="text-[11px] uppercase tracking-wide opacity-70">
                        {new Intl.DateTimeFormat(currentLocale(), { weekday: 'short' }).format(
                          dayDate,
                        )}
                      </span>
                      <span className="font-display text-xl font-bold">{dayDate.getDate()}</span>
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center justify-between rounded-xl border border-hairline bg-surface px-3 py-2 text-sm text-muted">
                <span>{t('Otra fecha')}</span>
                <input
                  type="date"
                  min={todayDateString()}
                  max={addDays(todayDateString(), 60)}
                  value={date}
                  onChange={(event) => {
                    setDate(event.target.value);
                    setTime(null);
                    setStylistId(null);
                    setStylistChosen(false);
                  }}
                  className="bg-transparent text-[16px] font-semibold text-ink outline-none"
                />
              </label>

              {availabilityQuery.isLoading ? (
                <div className="flex justify-center py-10">
                  <Spinner />
                </div>
              ) : slots.length === 0 ? (
                <div className="rounded-card border border-dashed border-hairline bg-surface px-4 py-6 text-center">
                  <BellRing className="mx-auto size-6 text-ink" />
                  <p className="mt-2 text-[15px] font-semibold">{t('No hay horas disponibles')}</p>
                  {!salon.waitlistEnabled || availabilityQuery.data?.bookingLimitReached ? (
                    <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
                      {t(
                        availabilityQuery.data?.bookingLimitReached
                          ? 'Este negocio ha alcanzado su límite de reservas para este mes. Prueba otra fecha o contacta con el establecimiento.'
                          : 'Prueba otra fecha o contacta con el establecimiento.',
                      )}
                    </p>
                  ) : (
                    <>
                      <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
                        {t('Apúntate y te avisaremos por Push si alguien cancela.')}
                      </p>
                      {authed === null ? (
                        <div className="mt-4 flex min-h-11 items-center justify-center">
                          <Spinner />
                        </div>
                      ) : authed ? (
                        <div className="mt-4 space-y-3 text-left">
                          <div className="grid grid-cols-2 gap-2">
                            <Field label={t('Hasta el día')}>
                              <input
                                type="date"
                                min={date}
                                max={addDays(date, 30)}
                                value={waitlistDateTo < date ? date : waitlistDateTo}
                                onChange={(event) => setWaitlistDateTo(event.target.value)}
                                className="h-11 w-full rounded-xl border border-hairline bg-surface px-2 text-[16px]"
                              />
                            </Field>
                            <div className="grid grid-cols-2 gap-1">
                              <Field label={t('Desde')}>
                                <input
                                  type="time"
                                  value={waitlistTimeFrom}
                                  onChange={(event) => setWaitlistTimeFrom(event.target.value)}
                                  className="h-11 w-full rounded-xl border border-hairline bg-surface px-1 text-[16px]"
                                />
                              </Field>
                              <Field label={t('Hasta')}>
                                <input
                                  type="time"
                                  value={waitlistTimeTo}
                                  onChange={(event) => setWaitlistTimeTo(event.target.value)}
                                  className="h-11 w-full rounded-xl border border-hairline bg-surface px-1 text-[16px]"
                                />
                              </Field>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={
                              waitlistMutation.isPending ||
                              Boolean(waitlistTimeFrom) !== Boolean(waitlistTimeTo)
                            }
                            onClick={() => waitlistMutation.mutate()}
                            className="min-h-11 w-full rounded-full bg-ink px-5 font-display text-sm font-bold text-paper disabled:opacity-50"
                          >
                            {waitlistMutation.isPending
                              ? t('Guardando…')
                              : t('Avisarme si se libera un hueco')}
                          </button>
                        </div>
                      ) : (
                        <Link
                          to="/login"
                          search={{ next: `/${slug}?service=${serviceId}&date=${date}` }}
                          className="mt-4 inline-flex min-h-11 items-center rounded-full bg-ink px-5 font-display text-sm font-bold text-paper"
                        >
                          {t('Inicia sesión para apuntarte')}
                        </Link>
                      )}
                      {waitlistMutation.isSuccess ? (
                        <>
                          <EnablePush
                            className="mt-3 text-left"
                            description={t('Activa los avisos para que podamos notificártelo')}
                          />
                          <Link
                            to="/mis-reservas"
                            className="mt-3 block text-sm font-bold underline underline-offset-2"
                          >
                            {t('Ver mi lista de espera')}
                          </Link>
                        </>
                      ) : null}
                    </>
                  )}
                  <p className="mx-auto mt-3 max-w-xs text-xs leading-relaxed text-muted">
                    {t('El hueco no se reserva automáticamente; será para quien confirme primero.')}
                  </p>
                </div>
              ) : (
                <p className="rounded-card border border-lime/40 bg-lime/10 px-4 py-3 text-sm text-ink">
                  {availableStylists.length === 1
                    ? t('1 profesional tiene huecos este día')
                    : t('{n} profesionales tienen huecos este día').replace(
                        '{n}',
                        String(availableStylists.length),
                      )}
                </p>
              )}
            </div>
          ) : step === 2 ? (
            <ul className="flex flex-col gap-2.5">
              {availableStylists.length > 1 ? (
                <li>
                  <StylistOption
                    selected={stylistChosen && stylistId === null}
                    name={t('Cualquiera')}
                    initial="✦"
                    onClick={() => {
                      setStylistId(null);
                      setStylistChosen(true);
                      setTime(null);
                    }}
                  />
                </li>
              ) : null}
              {availableStylists.map((s) => (
                <li key={s.id}>
                  <StylistOption
                    selected={stylistId === s.id}
                    name={s.name}
                    initial={s.name.charAt(0).toUpperCase()}
                    onClick={() => {
                      setStylistId(s.id);
                      setStylistChosen(true);
                      setTime(null);
                    }}
                  />
                </li>
              ))}
            </ul>
          ) : step === 3 ? (
            availableTimes.length === 0 ? (
              <p className="rounded-card border border-dashed border-hairline py-10 text-center text-[15px] text-muted">
                {t('No hay horas disponibles')}
              </p>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {availableTimes.map((slot) => (
                  <button
                    key={slot.time}
                    type="button"
                    onClick={() => setTime(slot.time)}
                    className={cn(
                      'min-h-11 rounded-full border text-sm font-bold tabular-nums transition-colors',
                      time === slot.time
                        ? 'border-lime bg-lime text-on-lime'
                        : 'border-hairline bg-surface hover:border-ink',
                    )}
                  >
                    <span>{slot.time}</span>
                    {slot.quote?.discountCents ? (
                      <span className="ml-1 text-[10px]">{formatPrice(slot.quote.priceCents)}</span>
                    ) : null}
                  </button>
                ))}
              </div>
            )
          ) : authed === null ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : authed === false ? (
            <div className="flex flex-col gap-5">
              <p className="text-[15px] text-muted">
                {t('Para reservar necesitas una cuenta. Es rápido con Google.')}
              </p>
              <GoogleSignInButton onSignedIn={() => setAuthed(true)} />
              <p className="text-center text-sm text-muted">
                <Link
                  to="/login"
                  search={{ next: `/${slug}?service=${serviceId}&date=${date}` }}
                  className="font-bold text-ink underline underline-offset-2"
                >
                  {t('o entra con email')}
                </Link>
              </p>
            </div>
          ) : profileQuery.isPending ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="rounded-card border border-hairline bg-surface px-4 py-3">
                <p className="text-sm text-muted">
                  {t('¿Es la cuenta de')}{' '}
                  <span className="font-semibold text-ink">{identityLabel}</span>?
                </p>
                <button
                  type="button"
                  onClick={switchAccount}
                  className="mt-1 text-sm font-bold text-ink underline underline-offset-2"
                >
                  {t('No, usar otra cuenta')}
                </button>
              </div>
              {needsCustomerName || needsCustomerPhone ? (
                <p className="text-sm text-muted">
                  {t('Completa los datos que faltan para reservar')}
                </p>
              ) : null}
              {needsCustomerName ? (
                <Field
                  label={t('Nombre')}
                  required
                  autoComplete="name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              ) : null}
              {needsCustomerPhone ? (
                <Field
                  label={t('Teléfono')}
                  type="tel"
                  required
                  autoComplete="tel"
                  hint={t('Por si el salón necesita contactarte')}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                />
              ) : null}
              {service?.intakePrompt ? (
                <div>
                  <label className="mb-1.5 block text-sm font-medium" htmlFor="intake-response">
                    {service.intakePrompt}
                  </label>
                  <textarea
                    id="intake-response"
                    value={intakeResponse}
                    onChange={(event) => setIntakeResponse(event.target.value)}
                    rows={3}
                    maxLength={1200}
                    className="w-full rounded-xl border border-hairline bg-surface p-3 text-[16px] outline-none focus:border-ink"
                    placeholder={t('Opcional')}
                  />
                </div>
              ) : null}
            </div>
          )}
        </motion.section>
      </AnimatePresence>

      <footer className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-paper/95 backdrop-blur">
        <div className="mx-auto w-full md:max-w-md px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          {service ? (
            <p className="mb-2 truncate text-sm text-muted">
              {service.name}
              {time ? (
                <>
                  {' · '}
                  <span className="font-medium text-ink tabular-nums">
                    {new Intl.DateTimeFormat(currentLocale(), {
                      day: 'numeric',
                      month: 'short',
                    }).format(new Date(`${date}T12:00:00`))}
                    , {time}
                  </span>
                  {stylistId ? ` · ${stylists.find((s) => s.id === stylistId)?.name ?? ''}` : ''}
                </>
              ) : null}
              {' · '}
              {estimatedDuration} {t('min')} · {formatPrice(estimatedPrice)}
              {selectedSlot?.quote?.promotion ? (
                <span className="ml-1 font-semibold text-coral">
                  {selectedSlot.quote.promotion.name}
                </span>
              ) : null}
            </p>
          ) : null}
          <Button
            size="lg"
            disabled={!canContinue || bookMutation.isPending}
            onClick={next}
            className="w-full"
          >
            {step === 4 ? (
              bookMutation.isPending ? (
                t('Reservando…')
              ) : (
                <>
                  <Check className="size-5" />
                  {t('Confirmar la reserva')}
                </>
              )
            ) : (
              t('Siguiente')
            )}
          </Button>
        </div>
      </footer>
    </main>
  );
}

function StylistOption({
  selected,
  name,
  initial,
  onClick,
}: {
  selected: boolean;
  name: string;
  initial: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3 rounded-card border p-4 text-left transition-all',
        selected ? 'border-lime bg-lime/10' : 'border-hairline bg-surface hover:border-ink',
      )}
    >
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-full font-display text-xl font-bold',
          selected ? 'bg-lime text-on-lime' : 'bg-paper-soft text-muted',
        )}
      >
        {initial}
      </span>
      <span className="text-[15px] font-medium">{name}</span>
    </button>
  );
}

function OptionRow({
  label,
  detail,
  selected,
  onClick,
}: {
  label: string;
  detail: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left',
        selected ? 'border-lime bg-lime/10' : 'border-hairline',
      )}
    >
      <span
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-full border text-xs',
          selected ? 'border-lime bg-lime text-ink' : 'border-hairline',
        )}
      >
        {selected ? '✓' : ''}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="block text-xs text-muted">{detail}</span>
      </span>
    </button>
  );
}
