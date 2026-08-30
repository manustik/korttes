import type { Salon, Stylist } from '@korttes/db';

export interface CustomerModificationPolicy {
  minCancellationHours: number;
  deadline: Date;
  allowed: boolean;
}

/** A professional override wins; otherwise the salon-wide protection rule applies. */
export function customerModificationPolicy(
  salon: Pick<Salon, 'minCancellationHours'>,
  stylist: Pick<Stylist, 'minCancellationHours'> | null | undefined,
  startsAt: Date,
  now = new Date(),
  serviceMinCancellationHours?: number | null,
): CustomerModificationPolicy {
  const minCancellationHours =
    serviceMinCancellationHours ?? stylist?.minCancellationHours ?? salon.minCancellationHours;
  const deadline = new Date(startsAt.getTime() - minCancellationHours * 60 * 60 * 1000);
  return {
    minCancellationHours,
    deadline,
    allowed: startsAt > now && now <= deadline,
  };
}
