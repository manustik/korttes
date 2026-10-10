import {
  getDb,
  type Promotion,
  promotions,
  type Service,
  salons,
  serviceComboItems,
  serviceOptions,
  serviceStylists,
  services,
} from '@korttes/db';
import { hasProPlan, localToUtcIso, localWeekday, timeStringToMinutes } from '@korttes/shared';
import { and, asc, eq, inArray } from 'drizzle-orm';

export type SelectionItemKind = 'base' | 'variant' | 'extra' | 'combo_component';

export interface ResolvedSelectionItem {
  serviceId: string | null;
  serviceOptionId: string | null;
  kind: SelectionItemKind;
  name: string;
  durationMinutes: number;
  priceCents: number;
  sortOrder: number;
}

export interface ResolvedServiceSelection {
  service: Service;
  durationMinutes: number;
  priceCents: number;
  originalPriceCents: number;
  discountCents: number;
  promotion: Promotion | null;
  items: ResolvedSelectionItem[];
  /** Service ids whose staff assignment must all be respected. */
  assignmentServiceIds: string[];
  selectedOptionIds: string[];
}

export class ServiceSelectionError extends Error {}

async function activePromotions(salonId: string): Promise<Promotion[]> {
  const salon = await getDb().query.salons.findFirst({ where: eq(salons.id, salonId) });
  if (!salon || !hasProPlan(salon)) return [];
  return getDb().query.promotions.findMany({
    where: and(eq(promotions.salonId, salonId), eq(promotions.isActive, true)),
  });
}

interface AppointmentContext {
  date: string;
  time: string;
  timezone: string;
}

function promotionDiscount(priceCents: number, promotion: Promotion): number {
  if (promotion.discountPercent != null) {
    return Math.min(priceCents, Math.round((priceCents * promotion.discountPercent) / 100));
  }
  return Math.min(priceCents, promotion.discountCents ?? 0);
}

export interface ServiceSelectionQuote {
  time: string;
  priceCents: number;
  originalPriceCents: number;
  discountCents: number;
  promotion: { id: string; name: string } | null;
}

export async function quoteServiceSelectionTimes(args: {
  salonId: string;
  selection: ResolvedServiceSelection;
  date: string;
  times: string[];
  timezone: string;
  promotionId?: string | null;
}): Promise<ServiceSelectionQuote[]> {
  const candidates = await activePromotions(args.salonId);
  return args.times.map((time) => {
    const appointment = { date: args.date, time, timezone: args.timezone };
    const applicable = candidates.filter((candidate) =>
      isPromotionApplicable(candidate, args.selection.service.id, appointment),
    );
    let promotion: Promotion | null = null;
    if (args.promotionId) {
      promotion = applicable.find((candidate) => candidate.id === args.promotionId) ?? null;
    } else {
      promotion =
        applicable
          .filter((candidate) => candidate.kind !== 'manual')
          .sort(
            (a, b) =>
              promotionDiscount(args.selection.originalPriceCents, b) -
              promotionDiscount(args.selection.originalPriceCents, a),
          )[0] ?? null;
    }
    const discountCents = promotion
      ? promotionDiscount(args.selection.originalPriceCents, promotion)
      : 0;
    return {
      time,
      priceCents: args.selection.originalPriceCents - discountCents,
      originalPriceCents: args.selection.originalPriceCents,
      discountCents,
      promotion: promotion ? { id: promotion.id, name: promotion.name } : null,
    };
  });
}

export function isPromotionApplicable(
  promotion: Promotion,
  serviceId: string,
  appointment: AppointmentContext,
  now = new Date(),
): boolean {
  if (!promotion.isActive) return false;
  if (promotion.serviceId && promotion.serviceId !== serviceId) return false;
  if (promotion.startsOn && appointment.date < promotion.startsOn) return false;
  if (promotion.endsOn && appointment.date > promotion.endsOn) return false;
  if (
    promotion.daysOfWeek.length > 0 &&
    !promotion.daysOfWeek.includes(localWeekday(appointment.date))
  ) {
    return false;
  }
  if (promotion.startsAtTime && appointment.time < promotion.startsAtTime.slice(0, 5)) return false;
  if (promotion.endsAtTime && appointment.time >= promotion.endsAtTime.slice(0, 5)) return false;
  if (promotion.kind === 'last_minute') {
    if (!promotion.maxLeadHours) return false;
    const startsAt = new Date(
      localToUtcIso(appointment.date, timeStringToMinutes(appointment.time), appointment.timezone),
    );
    const leadHours = (startsAt.getTime() - now.getTime()) / 3_600_000;
    if (leadHours < 0 || leadHours > promotion.maxLeadHours) return false;
  }
  return true;
}

function applyDiscountToItems(
  items: ResolvedSelectionItem[],
  discountCents: number,
): ResolvedSelectionItem[] {
  let remaining = discountCents;
  return items.map((item) => {
    if (remaining <= 0 || item.priceCents <= 0) return item;
    const applied = Math.min(item.priceCents, remaining);
    remaining -= applied;
    return { ...item, priceCents: item.priceCents - applied };
  });
}

/** Resolve variants, extras, combo components and the best applicable promotion. */
export async function resolveServiceSelection(args: {
  salonId: string;
  service: Service;
  optionIds?: string[];
  promotionId?: string | null;
  appointment?: AppointmentContext;
}): Promise<ResolvedServiceSelection> {
  const db = getDb();
  const selectedIds = [...new Set(args.optionIds ?? [])];
  const allOptions = await db.query.serviceOptions.findMany({
    where: and(eq(serviceOptions.serviceId, args.service.id), eq(serviceOptions.isActive, true)),
    orderBy: [asc(serviceOptions.sortOrder), asc(serviceOptions.createdAt)],
  });
  const selected = allOptions.filter((option) => selectedIds.includes(option.id));
  if (selected.length !== selectedIds.length)
    throw new ServiceSelectionError('invalid_service_option');

  let variant = selected.find((option) => option.kind === 'variant') ?? null;
  if (selected.filter((option) => option.kind === 'variant').length > 1) {
    throw new ServiceSelectionError('multiple_variants');
  }
  if (!variant)
    variant = allOptions.find((option) => option.kind === 'variant' && option.isDefault) ?? null;
  const extras = selected.filter((option) => option.kind === 'extra');

  const items: ResolvedSelectionItem[] = [];
  const assignmentServiceIds = [args.service.id];
  if (args.service.kind === 'combo') {
    const componentLinks = await db
      .select({
        serviceId: services.id,
        salonId: services.salonId,
        name: services.name,
        kind: services.kind,
      })
      .from(serviceComboItems)
      .innerJoin(services, eq(services.id, serviceComboItems.componentServiceId))
      .where(
        and(eq(serviceComboItems.comboServiceId, args.service.id), eq(services.isActive, true)),
      )
      .orderBy(asc(serviceComboItems.sortOrder));
    if (componentLinks.length < 2) throw new ServiceSelectionError('combo_needs_components');
    if (componentLinks.some((item) => item.salonId !== args.salonId || item.kind !== 'standard')) {
      throw new ServiceSelectionError('invalid_combo_component');
    }
    items.push({
      serviceId: args.service.id,
      serviceOptionId: null,
      kind: 'base',
      name: args.service.name,
      durationMinutes: args.service.durationMinutes,
      priceCents: args.service.priceCents,
      sortOrder: 0,
    });
    componentLinks.forEach((component, index) => {
      assignmentServiceIds.push(component.serviceId);
      items.push({
        serviceId: component.serviceId,
        serviceOptionId: null,
        kind: 'combo_component',
        name: component.name,
        durationMinutes: 0,
        priceCents: 0,
        sortOrder: index + 1,
      });
    });
  } else if (variant) {
    items.push(
      {
        serviceId: args.service.id,
        serviceOptionId: null,
        kind: 'base',
        name: args.service.name,
        durationMinutes: 0,
        priceCents: 0,
        sortOrder: 0,
      },
      {
        serviceId: args.service.id,
        serviceOptionId: variant.id,
        kind: 'variant',
        name: variant.name,
        durationMinutes: variant.durationMinutes,
        priceCents: variant.priceCents,
        sortOrder: 1,
      },
    );
  } else {
    items.push({
      serviceId: args.service.id,
      serviceOptionId: null,
      kind: 'base',
      name: args.service.name,
      durationMinutes: args.service.durationMinutes,
      priceCents: args.service.priceCents,
      sortOrder: 0,
    });
  }

  extras.forEach((extra, index) => {
    items.push({
      serviceId: args.service.id,
      serviceOptionId: extra.id,
      kind: 'extra',
      name: extra.name,
      durationMinutes: extra.durationMinutes,
      priceCents: extra.priceCents,
      sortOrder: items.length + index,
    });
  });

  const durationMinutes = items.reduce((sum, item) => sum + item.durationMinutes, 0);
  const originalPriceCents = items.reduce((sum, item) => sum + item.priceCents, 0);
  if (durationMinutes < 5 || durationMinutes > 480 || durationMinutes % 5 !== 0) {
    throw new ServiceSelectionError('invalid_total_duration');
  }

  let promotion: Promotion | null = null;
  if (args.appointment) {
    const candidates = await activePromotions(args.salonId);
    const applicable = candidates.filter((candidate) =>
      isPromotionApplicable(candidate, args.service.id, args.appointment as AppointmentContext),
    );
    if (args.promotionId) {
      promotion = applicable.find((candidate) => candidate.id === args.promotionId) ?? null;
      if (!promotion) throw new ServiceSelectionError('promotion_not_applicable');
    } else {
      promotion =
        applicable
          .filter((candidate) => candidate.kind !== 'manual')
          .sort(
            (a, b) =>
              promotionDiscount(originalPriceCents, b) - promotionDiscount(originalPriceCents, a),
          )[0] ?? null;
    }
  } else if (args.promotionId) {
    throw new ServiceSelectionError('promotion_requires_appointment');
  }
  const discountCents = promotion ? promotionDiscount(originalPriceCents, promotion) : 0;

  return {
    service: args.service,
    durationMinutes,
    priceCents: originalPriceCents - discountCents,
    originalPriceCents,
    discountCents,
    promotion,
    items: applyDiscountToItems(items, discountCents),
    assignmentServiceIds: [...new Set(assignmentServiceIds)],
    selectedOptionIds: selected.map((option) => option.id),
  };
}

/** Intersect explicit staff assignments across a service and all combo components. */
export async function allowedStylistsForSelection(
  serviceIds: string[],
): Promise<Set<string> | null> {
  const db = getDb();
  if (serviceIds.length === 0) return null;
  const rows = await db
    .select({ serviceId: serviceStylists.serviceId, stylistId: serviceStylists.stylistId })
    .from(serviceStylists)
    .where(inArray(serviceStylists.serviceId, serviceIds));
  const assigned = new Map<string, Set<string>>();
  for (const serviceId of serviceIds) assigned.set(serviceId, new Set());
  for (const row of rows) assigned.get(row.serviceId)?.add(row.stylistId);
  const constrained = [...assigned.values()].filter((set) => set.size > 0);
  if (constrained.length === 0) return null;
  const [first, ...rest] = constrained;
  if (!first) return null;
  return new Set([...first].filter((stylistId) => rest.every((set) => set.has(stylistId))));
}
