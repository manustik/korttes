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
import type { DayHoursDto } from '@/lib/types';

export const Route = createFileRoute('/panel/settings/hours')({
  component: HoursPage,
});

function HoursPage() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const hoursQuery = useQuery({
    queryKey: ['opening-hours'],
    queryFn: () => adminApi<{ openingHours: DayHoursDto[] }>('/opening-hours'),
  });

  const [week, setWeek] = useState<WeekDraft>(defaultWeekDraft());

  useEffect(() => {
    if (hoursQuery.data) {
      setWeek(weekDraftFromDays(hoursQuery.data.openingHours));
    }
  }, [hoursQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      adminApi('/opening-hours', { method: 'PUT', body: JSON.stringify(weekDraftToDays(week)) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['opening-hours'] });
      toast.success(tx('Cambios guardados'));
    },
    onError: () => toast.error(tx('No se ha podido guardar')),
  });

  return (
    <main className="safe-top px-5 pb-8">
      <SettingsHeader title={t('Horario')} />
      {hoursQuery.isLoading ? (
        <PageLoader />
      ) : (
        <>
          <WeekHoursEditor value={week} onChange={setWeek} locale={currentLocale()} />
          <Button
            size="lg"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
            className="mt-5 w-full"
          >
            {saveMutation.isPending ? t('Guardando…') : t('Guardar')}
          </Button>
        </>
      )}
    </main>
  );
}
