export type Role = 'GUEST' | 'STAFF' | 'MANAGER' | 'OWNER';
export type Duty = 'RECEPTION' | 'ROOM_SERVICE' | 'KITCHEN' | 'HOUSEKEEPING' | 'HOST';

export const DUTY_LABELS: Record<Duty, string> = {
  RECEPTION: 'Front desk',
  HOST: 'Lounge host',
  ROOM_SERVICE: 'Room service',
  KITCHEN: 'Kitchen',
  HOUSEKEEPING: 'Housekeeping',
};

export interface BranchSummary {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  currency: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: Role;
  branchId?: string | null;
  duties?: Duty[];
  jobTitle?: string | null;
  mustChangePassword?: boolean;
  branch?: BranchSummary;
}

/** A hotel location. */
export interface Branch extends BranchSummary {
  /** ISO country code, e.g. "NG". */
  country?: string | null;
  countryName?: string | null;
  state?: string | null;
  /** "Lekki, Lagos, Nigeria" (whatever parts are set). */
  location?: string | null;
  description: string | null;
  heroImageUrl: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  timezone: string;
  checkInTime: string;
  checkOutTime: string;
  cancellationPolicy: string | null;
  roomServiceEnabled: boolean;
  /** The location has lounge spaces guests can reserve. */
  hasLounge?: boolean;
}

/** What /api/settings returns: the brand plus its open locations. */
export interface BrandSettings {
  name: string;
  tagline: string;
  description: string;
  logoUrl: string | null;
  heroImageUrl: string | null;
  primaryColor: string;
  accentColor: string;
  email: string | null;
  amenities: { name: string; imageUrl: string | null }[];
  payments: HotelSettings['payments'];
  branches: Branch[];
}

/** Brand merged with the chosen location (see lib/settings). */
export interface HotelSettings {
  name: string;
  tagline: string;
  description: string;
  logoUrl: string | null;
  heroImageUrl: string | null;
  primaryColor: string;
  accentColor: string;
  currency: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  /** The chosen location's city, state and country in one line. */
  location: string | null;
  checkInTime: string;
  checkOutTime: string;
  cancellationPolicy: string;
  amenities: { name: string; imageUrl: string | null }[];
  payments: { payAtHotel: boolean; online: boolean; provider: string; testMode: boolean; holdMinutes: number };
  roomServiceEnabled: boolean;
}

export interface Availability {
  available: boolean;
  unitsLeft: number;
  nights: number;
  totalPrice: number;
}

export interface Room {
  id: string;
  slug: string;
  name: string;
  description: string;
  pricePerNight: number;
  capacity: number;
  bedType: string | null;
  totalUnits: number;
  sizeSqm: number | null;
  imageUrl: string;
  gallery: string[];
  features: string[];
  availability?: Availability;
  branch?: BranchSummary;
  currency?: string;
}

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED';
export type PaymentState = 'UNPAID' | 'PARTIAL' | 'PAID' | 'REFUND_DUE' | 'REFUNDED' | 'NONE';

export interface Payment {
  id: string;
  reference: string;
  purpose: 'BOOKING' | 'ORDER' | 'RESERVATION';
  amount: number;
  currency: string;
  provider: string;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'REFUNDED';
  checkoutUrl: string | null;
}

export interface Folio {
  room: number;
  roomService: number;
  charges: number;
  paid: number;
  refunded: number;
  balance: number;
}

export interface Booking {
  id: string;
  reference: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  pricePerNight: number;
  totalPrice: number;
  status: BookingStatus;
  paymentMethod: 'ONLINE' | 'PAY_AT_HOTEL';
  holdExpiresAt: string | null;
  specialRequests: string | null;
  cancelReason: string | null;
  createdAt: string;
  roomNumber: string | null;
  folio?: Folio;
  paymentState?: PaymentState;
  room?: { id: string; name: string; slug: string; imageUrl: string };
  currency?: string;
  branch?: BranchSummary;
  guest?: { id: string; name: string; email?: string; phone?: string | null };
}

export interface Quote {
  available: boolean;
  unitsLeft: number;
  capacity: number;
  nights: number;
  pricePerNight: number;
  totalPrice: number;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  tags: string[];
  prepMinutes: number | null;
  isAvailable: boolean;
}

export interface MenuCategory {
  id: string;
  name: string;
  description: string | null;
  items: MenuItem[];
}

export type OrderStatus = 'PENDING_PAYMENT' | 'RECEIVED' | 'PREPARING' | 'READY' | 'ON_THE_WAY' | 'DELIVERED' | 'CANCELLED';

export interface Order {
  id: string;
  reference: string;
  bookingId: string | null;
  reservationId?: string | null;
  /** Where the food goes: a hotel room, or a lounge table. */
  destination?: 'ROOM' | 'TABLE';
  table?: { reservationReference: string; label: string | null; spaceName: string } | null;
  status: OrderStatus;
  paymentMethod: 'ONLINE' | 'ROOM_CHARGE' | 'TABLE_BILL';
  total: number;
  createdAt: string;
  roomNumber: string | null;
  items: { id: string; name: string; quantity: number; lineTotal: number }[];
  currency?: string;
  notes?: string | null;
  // Staff board
  guest?: { id: string | null; name: string };
  claimedBy?: { id: string; name: string } | null;
  preparedBy?: { id: string; name: string } | null;
  waitingMinutes?: number;
  alert?: boolean;
  mine?: boolean;
  deliveredAt?: string | null;
}

export interface Shift {
  id: string;
  startedAt: string;
  endedAt: string | null;
  minutes: number;
  open: boolean;
}

export interface StaffPerformance {
  minutesWorked: number;
  shifts: number;
  ordersDelivered: number;
  avgDeliveryMinutes: number | null;
  ordersPrepared: number;
  checkIns: number;
  checkOuts: number;
  paymentsTaken: number;
  roomsCleaned: number;
  partiesSeated?: number;
}

export interface StaffMe {
  user: User;
  branch: Branch;
  shift: Shift | null;
  today: StaffPerformance | null;
}

export interface BoardUnit {
  id: string;
  number: string;
  floor: string | null;
  roomName: string;
  status: 'AVAILABLE' | 'OUT_OF_SERVICE';
  housekeeping: 'CLEAN' | 'DIRTY';
  occupancy: 'OCCUPIED' | 'VACANT' | 'OUT_OF_SERVICE';
  departingToday: boolean;
  booking: Booking | null;
}

/* ---------- lounge ---------- */

export type LoungeKind = 'TABLES' | 'PRIVATE';
export type LoungePricing = 'FREE' | 'DEPOSIT' | 'HIRE_FEE';

export interface LoungeSpace {
  id: string;
  branchId: string;
  slug: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  kind: LoungeKind;
  capacity: number;
  minPartySize: number;
  maxPartySize: number;
  openingTime: string;
  closingTime: string;
  slotMinutes: number;
  durationMinutes: number;
  pricing: LoungePricing;
  price: number;
  terms: string | null;
  currency?: string;
}

export interface LoungeSlot {
  time: string;
  startMinute: number;
  startsAt: string;
  available: boolean;
  seatsLeft?: number;
}

export type ReservationStatus =
  | 'REQUESTED'
  | 'PENDING_PAYMENT'
  | 'CONFIRMED'
  | 'SEATED'
  | 'COMPLETED'
  | 'NO_SHOW'
  | 'CANCELLED'
  | 'DECLINED';

export interface Reservation {
  id: string;
  reference: string;
  branchId: string;
  guestName: string;
  guestPhone?: string | null;
  date: string;
  time: string;
  endTime: string;
  startsAt: string;
  partySize: number;
  kind: LoungeKind;
  pricing: LoungePricing;
  depositAmount: number;
  currency: string;
  status: ReservationStatus;
  occasion: string | null;
  notes: string | null;
  tableLabel: string | null;
  holdExpiresAt: string | null;
  cancelReason: string | null;
  space?: { id: string; name: string; kind: LoungeKind };
  branch?: BranchSummary;
  bill?: { hireFee: number; dining: number; charges: number; paid: number; refunded: number; balance: number; credit: number; upfrontDue: number };
  paymentState?: PaymentState;
  orders?: Order[];
}

/* ---------- notifications (staff) ---------- */

export type NotificationCategory = 'bookings' | 'orders' | 'reservations' | 'alerts';

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  kind: string;
  title: string;
  body: string;
  /** Staff dashboard path, e.g. "/staff/orders" or "/staff/lounge/abc". */
  link: string | null;
  entity: string | null;
  entityId: string | null;
  read: boolean;
  createdAt: string;
}

export type NotificationPrefs = Record<NotificationCategory, { email: boolean; inApp: boolean }>;
