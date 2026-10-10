import { localToUtcIso, utcToLocalDateString } from './time';

export const FREE_MONTHLY_BOOKING_LIMIT = 30;
export const PRO_PRICE_CENTS = 1699;
export type SalonPlan = 'free' | 'pro';
export type ProFeature =
  | 'team'
  | 'crm'
  | 'analytics'
  | 'advanced_protection'
  | 'loyalty'
  | 'waitlist'
  | 'recurring'
  | 'operations';

export interface SalonEntitlement {
  subscriptionStatus: string;
  currentPeriodEnd: string | Date | null;
  accessSuspended?: boolean;
}

export function hasProPlan(salon: SalonEntitlement, now = new Date()): boolean {
  return (
    !salon.accessSuspended &&
    salon.subscriptionStatus === 'active' &&
    salon.currentPeriodEnd !== null &&
    new Date(salon.currentPeriodEnd).getTime() > now.getTime()
  );
}

export function salonPlan(salon: SalonEntitlement, now = new Date()): SalonPlan {
  return hasProPlan(salon, now) ? 'pro' : 'free';
}

/** Half-open UTC range for a calendar month in the salon's timezone. */
export function bookingMonthRange(month: string, timezone: string): { from: Date; to: Date } {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('invalid_month');
  const [year = 0, monthNumber = 0] = month.split('-').map(Number);
  const next = new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 7);
  return {
    from: new Date(localToUtcIso(`${month}-01`, 0, timezone)),
    to: new Date(localToUtcIso(`${next}-01`, 0, timezone)),
  };
}

export function currentBookingMonth(timezone: string, now = new Date()): string {
  return utcToLocalDateString(now, timezone).slice(0, 7);
}

export interface PlanSummary {
  plan: SalonPlan;
  suspended: boolean;
  month: string;
  used: number;
  limit: number | null;
  remaining: number | null;
  warning: 'none' | 'near_limit' | 'limit_reached';
  freeStylistId: string | null;
  professionals: { id: string; name: string }[];
}
