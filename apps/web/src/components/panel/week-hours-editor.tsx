import type { DayHoursInput } from '@korttes/shared';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export interface DayDraft {
  enabled: boolean;
  opensAt: string;
  closesAt: string;
  hasBreak: boolean;
  breakStartsAt: string;
  breakEndsAt: string;
}

export type WeekDraft = Record<number, DayDraft>;

/** Monday-first ordering of JS weekday numbers (0=Sunday). */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function defaultWeekDraft(): WeekDraft {
  const draft: WeekDraft = {};
  for (const weekday of WEEK_ORDER) {
    draft[weekday] = {
      enabled: weekday !== 0,
      opensAt: '09:00',
      closesAt: '19:00',
      hasBreak: false,
      breakStartsAt: '13:00',
      breakEndsAt: '15:00',
    };
  }
  return draft;
}

export function weekDraftFromDays(days: DayHoursInput[]): WeekDraft {
  const draft = defaultWeekDraft();
  for (const weekday of WEEK_ORDER) {
    const day = days.find((d) => d.weekday === weekday);
    draft[weekday] = day
      ? {
          enabled: true,
          opensAt: day.opensAt.slice(0, 5),
          closesAt: day.closesAt.slice(0, 5),
          hasBreak: day.breakStartsAt != null,
          breakStartsAt: day.breakStartsAt?.slice(0, 5) ?? '13:00',
          breakEndsAt: day.breakEndsAt?.slice(0, 5) ?? '15:00',
        }
      : { ...defaultWeekDraft()[weekday]!, enabled: false };
  }
  return draft;
}

export function weekDraftToDays(draft: WeekDraft): DayHoursInput[] {
  return WEEK_ORDER.filter((w) => draft[w]?.enabled).map((weekday) => {
    const d = draft[weekday]!;
    return {
      weekday,
      opensAt: d.opensAt,
      closesAt: d.closesAt,
      breakStartsAt: d.hasBreak ? d.breakStartsAt : null,
      breakEndsAt: d.hasBreak ? d.breakEndsAt : null,
    };
  });
}

export function weekdayName(weekday: number, locale: string): string {
  // 2026-06-07 is a Sunday; offset to the wanted weekday.
  const date = new Date(Date.UTC(2026, 5, 7 + weekday));
  return new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(date);
}

function TimeInput({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <input
      type="time"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'h-10 min-w-0 w-full flex-1 rounded-lg border border-hairline bg-surface px-2 text-sm tabular-nums text-ink',
        'outline-none focus:border-ink focus:ring-2 focus:ring-ink/10',
        'disabled:opacity-40',
      )}
    />
  );
}

export function WeekHoursEditor({
  value,
  onChange,
  locale,
}: {
  value: WeekDraft;
  onChange: (next: WeekDraft) => void;
  locale: string;
}) {
  const { t } = useI18n();

  function patch(weekday: number, partial: Partial<DayDraft>) {
    const current = value[weekday];
    if (!current) return;
    onChange({ ...value, [weekday]: { ...current, ...partial } });
  }

  return (
    <div className="flex flex-col divide-y divide-hairline rounded-card border border-hairline bg-surface">
      {WEEK_ORDER.map((weekday) => {
        const day = value[weekday];
        if (!day) return null;
        return (
          <div key={weekday} className="flex flex-col gap-2.5 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[15px] font-medium capitalize">
                {weekdayName(weekday, locale)}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={day.enabled}
                onClick={() => patch(weekday, { enabled: !day.enabled })}
                className={cn(
                  'relative h-7 w-12 rounded-full transition-colors',
                  day.enabled ? 'bg-lime' : 'bg-hairline',
                )}
              >
                <span
                  className={cn(
                    'absolute top-1 size-5 rounded-full transition-all',
                    day.enabled ? 'left-6 bg-ink' : 'left-1 bg-white',
                  )}
                />
              </button>
            </div>
            {day.enabled ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-sm text-muted">
                  <TimeInput value={day.opensAt} onChange={(v) => patch(weekday, { opensAt: v })} />
                  <span>–</span>
                  <TimeInput
                    value={day.closesAt}
                    onChange={(v) => patch(weekday, { closesAt: v })}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                  <label className="flex min-h-10 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={day.hasBreak}
                      onChange={(e) => patch(weekday, { hasBreak: e.target.checked })}
                      className="size-4 accent-lime"
                    />
                    {t('Descanso')}
                  </label>
                  {day.hasBreak ? (
                    <span className="flex min-w-0 w-full items-center gap-2">
                      <TimeInput
                        value={day.breakStartsAt}
                        onChange={(v) => patch(weekday, { breakStartsAt: v })}
                      />
                      <span>–</span>
                      <TimeInput
                        value={day.breakEndsAt}
                        onChange={(v) => patch(weekday, { breakEndsAt: v })}
                      />
                    </span>
                  ) : null}
                </div>
              </div>
            ) : (
              <span className="text-sm text-muted">{t('Cerrado')}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
