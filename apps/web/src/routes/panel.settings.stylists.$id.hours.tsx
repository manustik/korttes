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

export const Route = createFileRoute('/panel/settings/stylists/$id/hours')({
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
  useEffect(() => {
    if (hoursQuery.data) setWeek(weekDraftFromDays(hoursQuery.data.openingHours));
  }, [hoursQuery.data]);

  const save = useMutation({
    mutationFn: () =>
      adminApi(`/stylists/${id}/hours`, {
        method: 'PUT',
        body: JSON.stringify(weekDraftToDays(week)),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['stylist-hours', id] });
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
