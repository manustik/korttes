/** API response shapes (kept in sync with apps/api routes). */

export interface PublicSalon {
  name: string;
  slug: string;
  address: string | null;
  phone: string | null;
  timezone: string;
  logoUrl?: string | null;
  publicNotice?: string | null;
  instagram?: string | null;
  waitlistEnabled?: boolean;
}

export interface PublicService {
  id: string;
  name: string;
  durationMinutes: number;
  priceCents: number;
  description: string | null;
  category: string | null;
  imageUrl: string | null;
  kind: 'standard' | 'combo';
  intakePrompt: string | null;
  options: ServiceOption[];
  comboServiceIds: string[];
  stylistIds: string[];
}

export interface ServiceOption {
  id: string;
  serviceId: string;
  kind: 'variant' | 'extra';
  name: string;
  durationMinutes: number;
  priceCents: number;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface PublicStylist {
  id: string;
  name: string;
}

export interface DayHoursDto {
  weekday: number;
  opensAt: string;
  closesAt: string;
  breakStartsAt: string | null;
  breakEndsAt: string | null;
}

export interface PublicSalonResponse {
  salon: PublicSalon;
  services: PublicService[];
  stylists: PublicStylist[];
  openingHours: DayHoursDto[];
  /** Specific dates the salon is closed (holidays), 'YYYY-MM-DD'. */
  closedDates?: string[];
}

export interface AvailabilityResponse {
  date: string;
  bookingLimitReached?: boolean;
  slots: {
    time: string;
    stylistIds: string[];
    quote?: {
      priceCents: number;
      originalPriceCents: number;
      discountCents: number;
      promotion: { id: string; name: string } | null;
    };
  }[];
  selection: {
    durationMinutes: number;
    priceCents: number;
    originalPriceCents: number;
    discountCents: number;
    promotion: { id: string; name: string } | null;
  };
}

export interface BookingDetail {
  id: string;
  startsAt: string;
  endsAt: string;
  status: 'confirmed' | 'cancelled' | 'no_show' | 'completed';
  customerName: string;
  salon: PublicSalon | null;
  service: { name: string; durationMinutes: number; priceCents: number } | null;
  stylist: { name: string } | null;
}

export interface Salon {
  id: string;
  name: string;
  slug: string;
  address: string | null;
  phone: string | null;
  timezone: string;
  slotGranularityMinutes: number;
  logoUrl: string | null;
  publicNotice: string | null;
  instagram: string | null;
  isPublic: boolean;
  googleReviewUrl: string | null;
  assignmentStrategy: 'balanced' | 'round_robin' | 'least_busy' | 'manual';
}

export interface Stylist {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
  minCancellationHours: number | null;
  bookingAdvanceDays: number | null;
  maxCustomerBookingsPerDay: number | null;
  notifyNewBooking: boolean;
  notifyCancellation: boolean;
  workerId: string | null;
  role: 'worker' | 'manager' | 'receptionist';
  permissions: {
    agenda?: boolean;
    clients?: boolean;
    stats?: boolean;
    operations?: boolean;
  };
  commissionBps: number;
  productCommissionBps: number;
  monthlyTargetCents: number | null;
  allowWalkIns: boolean;
  employmentStartedAt: string | null;
}

export interface Service {
  id: string;
  name: string;
  durationMinutes: number;
  priceCents: number;
  isActive: boolean;
  sortOrder: number;
  description: string | null;
  category: string | null;
  imageUrl: string | null;
  kind: 'standard' | 'combo';
  minCancellationHours: number | null;
  intakePrompt: string | null;
  rebookIntervalWeeks: number | null;
  options: ServiceOption[];
  comboServiceIds: string[];
  /** Stylists who perform this service. Empty = every stylist does it. */
  stylistIds?: string[];
}

export interface AgendaBooking {
  id: string;
  startsAt: string;
  endsAt: string;
  status: 'confirmed' | 'cancelled' | 'no_show' | 'completed';
  customerName: string;
  customerPhone: string;
  stylistId: string;
  stylistName: string;
  serviceName: string;
  priceCents: number;
  source?: 'online' | 'phone' | 'walk_in' | 'admin';
  confirmationStatus?: 'not_required' | 'pending' | 'confirmed' | 'expired';
}

export interface TimeBlockDto {
  id: string;
  /** null = the whole salon is blocked. */
  stylistId: string | null;
  stylistName: string | null;
  startsAt: string;
  endsAt: string;
  reason: string | null;
}
