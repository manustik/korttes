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
}

export interface PublicService {
  id: string;
  name: string;
  durationMinutes: number;
  priceCents: number;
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
  slots: { time: string; stylistIds: string[] }[];
}

export interface BookingDetail {
  id: string;
  startsAt: string;
  endsAt: string;
  status: 'confirmed' | 'cancelled' | 'no_show';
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
}

export interface Service {
  id: string;
  name: string;
  durationMinutes: number;
  priceCents: number;
  isActive: boolean;
  sortOrder: number;
  /** Stylists who perform this service. Empty = every stylist does it. */
  stylistIds?: string[];
}

export interface AgendaBooking {
  id: string;
  startsAt: string;
  endsAt: string;
  status: 'confirmed' | 'cancelled' | 'no_show';
  customerName: string;
  customerPhone: string;
  stylistId: string;
  stylistName: string;
  serviceName: string;
  priceCents: number;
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
