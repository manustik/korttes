import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from '@/components/panel/settings-header';
import {
  defaultWeekDraft,
  type WeekDraft,
  WeekHoursEditor,
  weekDraftFromDays,
  weekDraftToDays,
} from '@/components/panel/week-hours-editor';
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/ui/spinner';
import { adminApi } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { currentLocale, tx } from '@/lib/i18n-core';
import type { DayHoursDto, Stylist } from '@/lib/types';

export const Route = createFileRoute('/panel/settings/stylist-hours/$id')({
  component: StylistHoursPage,
});

function StylistHoursPage() {
  const { t } = useI18n();
  const { id } = Route.useParams();
  const qc = useQueryClient();

  const hoursQuery = useQuery({
    queryKey: ['stylist-hours', id],
    queryFn: () => adminApi<{ openingHours: DayHoursDto[] }>(`/stylists/${id}/hours`),
  });
  const stylistsQuery = useQuery({
    queryKey: ['stylists'],
    queryFn: () => adminApi<{ stylists: Stylist[] }>('/stylists'),
  });

  const [week, setWeek] = useState<WeekDraft>(defaultWeekDraft());
  const [minCancellationHours, setMinCancellationHours] = useState('');
  const [bookingAdvanceDays, setBookingAdvanceDays] = useState('');
  const [maxCustomerBookingsPerDay, setMaxCustomerBookingsPerDay] = useState('');
  const [notifyNewBooking, setNotifyNewBooking] = useState(true);
  const [notifyCancellation, setNotifyCancellation] = useState(true);
  useEffect(() => {
    if (hoursQuery.data) setWeek(weekDraftFromDays(hoursQuery.data.openingHours));
  }, [hoursQuery.data]);
  useEffect(() => {
    const stylist = stylistsQuery.data?.stylists.find((item) => item.id === id);
    if (!stylist) return;
    setMinCancellationHours(stylist.minCancellationHours?.toString() ?? '');
    setBookingAdvanceDays(stylist.bookingAdvanceDays?.toString() ?? '');
    setMaxCustomerBookingsPerDay(stylist.maxCustomerBookingsPerDay?.toString() ?? '');
    setNotifyNewBooking(stylist.notifyNewBooking);
    setNotifyCancellation(stylist.notifyCancellation);
  }, [id, stylistsQuery.data]);

  const save = useMutation({
    mutationFn: () =>
      Promise.all([
        adminApi(`/stylists/${id}/hours`, {
          method: 'PUT',
          body: JSON.stringify(weekDraftToDays(week)),
        }),
        adminApi(`/stylists/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            minCancellationHours: minCancellationHours ? Number(minCancellationHours) : null,
            bookingAdvanceDays: bookingAdvanceDays ? Number(bookingAdvanceDays) : null,
            maxCustomerBookingsPerDay: maxCustomerBookingsPerDay
              ? Number(maxCustomerBookingsPerDay)
              : null,
            notifyNewBooking,
            notifyCancellation,
          }),
        }),
      ]),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stylist-hours', id] });
      qc.invalidateQueries({ queryKey: ['stylists'] });
      toast.success(tx('Cambios guardados'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  const name = stylistsQuery.data?.stylists.find((s) => s.id === id)?.name ?? t('Horario');

  return (
    <main className="safe-top px-5 pb-8">
      <SettingsHeader title={name} back="/panel/settings/stylists" />
      <p className="-mt-2 mb-4 text-sm text-muted">
        {t('Si no defines nada, sigue el horario del salón.')}
      </p>
      {hoursQuery.isLoading ? (
        <PageLoader />
      ) : (
        <>
          <WeekHoursEditor value={week} onChange={setWeek} locale={currentLocale()} />
          <section className="mt-6 rounded-card border border-hairline bg-surface p-4">
            <h2 className="font-display text-lg font-bold">{t('Reglas del profesional')}</h2>
            <p className="mt-1 text-sm text-muted">
              {t('Deja un campo vacío para usar la configuración general del negocio.')}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <NumberSetting
                label={t('Cancelar con antelación')}
                suffix={t('horas')}
                value={minCancellationHours}
                onChange={setMinCancellationHours}
              />
              <NumberSetting
                label={t('Reservar con antelación')}
                suffix={t('días')}
                value={bookingAdvanceDays}
                onChange={setBookingAdvanceDays}
              />
              <NumberSetting
                label={t('Citas por cliente y día')}
                suffix={t('máximo')}
                value={maxCustomerBookingsPerDay}
                onChange={setMaxCustomerBookingsPerDay}
              />
            </div>
          </section>

          <section className="mt-4 overflow-hidden rounded-card border border-hairline bg-surface">
            <NotificationToggle
              label={t('Avisar de nuevas reservas')}
              on={notifyNewBooking}
              onClick={() => setNotifyNewBooking((value) => !value)}
            />
            <NotificationToggle
              label={t('Avisar de cancelaciones')}
              on={notifyCancellation}
              onClick={() => setNotifyCancellation((value) => !value)}
            />
          </section>
          <Button
            size="lg"
            disabled={save.isPending}
            onClick={() => save.mutate()}
            className="mt-5 w-full"
          >
            {save.isPending ? t('Guardando…') : t('Guardar')}
          </Button>
        </>
      )}
    </main>
  );
}

function NumberSetting({
  label,
  suffix,
  value,
  onChange,
}: {
  label: string;
  suffix: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-sm text-muted">
      <span>{label}</span>
      <span className="flex items-center gap-2 rounded-xl border border-hairline bg-paper px-3">
        <input
          value={value}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))}
          inputMode="numeric"
          placeholder="—"
          className="h-11 min-w-0 flex-1 bg-transparent text-[16px] font-semibold text-ink outline-none"
        />
        <span className="shrink-0 text-xs">{suffix}</span>
      </span>
    </label>
  );
}

function NotificationToggle({
  label,
  on,
  onClick,
}: {
  label: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <div className="flex items-center justify-between border-b border-hairline px-4 py-3 last:border-b-0">
      <span className="text-[15px] font-medium">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={onClick}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-lime' : 'bg-hairline'}`}
      >
        <span
          className={`absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : 'translate-x-0'}`}
        />
      </button>
    </div>
  );
}
