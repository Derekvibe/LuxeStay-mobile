import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { useAuth } from './auth';
import { useSettings } from './settings';
import type { Booking, LoungeSlot, LoungeSpace, MenuCategory, Order, Reservation } from './types';

export function useMyBookings() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['my-bookings', user?.id],
    enabled: !!user,
    queryFn: () => api<{ bookings: Booking[] }>('/api/bookings/me').then((r) => r.bookings),
  });
}

/** The booking the guest is staying in right now (unlocks room service). */
export function useCurrentStay() {
  const q = useMyBookings();
  return { ...q, stay: q.data?.find((b) => b.status === 'CHECKED_IN') ?? null };
}

/** A location's menu (slug). */
export function useMenu(branch: string | undefined) {
  return useQuery({
    queryKey: ['menu', branch],
    enabled: !!branch,
    queryFn: () => api<{ categories: MenuCategory[] }>(`/api/menu?branch=${encodeURIComponent(branch!)}`).then((r) => r.categories),
  });
}

export function useMyOrders() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['my-orders', user?.id],
    enabled: !!user,
    refetchInterval: (q) => (q.state.data?.some((o) => !['DELIVERED', 'CANCELLED'].includes(o.status)) ? 15_000 : false),
    queryFn: () => api<{ orders: Order[] }>('/api/orders/me').then((r) => r.orders),
  });
}

/* ---------- lounge ---------- */

export function useLoungeSpaces(branch: string | undefined) {
  return useQuery({
    queryKey: ['lounge-spaces', branch],
    enabled: !!branch,
    queryFn: () => api<{ spaces: LoungeSpace[] }>(`/api/lounge/spaces?branch=${encodeURIComponent(branch!)}`).then((r) => r.spaces),
  });
}

export function useLoungeAvailability(spaceId: string | undefined, date: string, partySize: number) {
  return useQuery({
    queryKey: ['lounge-availability', spaceId, date, partySize],
    enabled: !!spaceId && partySize > 0,
    retry: false,
    queryFn: () =>
      api<{ slots: LoungeSlot[] }>(`/api/lounge/spaces/${encodeURIComponent(spaceId!)}/availability?date=${date}&partySize=${partySize}`).then((r) => r.slots),
  });
}

export function useMyReservations() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['my-reservations', user?.id],
    enabled: !!user,
    refetchInterval: (q) => (q.state.data?.some((r) => r.status === 'SEATED') ? 20_000 : false),
    queryFn: () => api<{ reservations: Reservation[] }>('/api/reservations/me').then((r) => r.reservations),
  });
}

export type OrderTarget =
  | { kind: 'TABLE'; reservation: Reservation; label: string }
  | { kind: 'ROOM'; booking: Booking; label: string };

/**
 * Where a food order can go for the location being viewed: the lounge table
 * the guest is seated at, and/or their room (when room service is on).
 */
export function useOrderTargets(): OrderTarget[] {
  const { settings, branch } = useSettings();
  const { stay } = useCurrentStay();
  const table = useMyReservations().data?.find((r) => r.status === 'SEATED') ?? null;
  const out: OrderTarget[] = [];
  if (table && (!branch || table.branchId === branch.id)) {
    out.push({ kind: 'TABLE', reservation: table, label: `${table.tableLabel ? `Table ${table.tableLabel}` : 'Your table'} · ${table.space?.name ?? 'Lounge'}` });
  }
  if (stay && settings?.roomServiceEnabled) out.push({ kind: 'ROOM', booking: stay, label: `Room ${stay.roomNumber ?? '—'}` });
  return out;
}
