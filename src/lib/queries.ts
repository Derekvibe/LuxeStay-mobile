import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { useAuth } from './auth';
import type { Booking, MenuCategory, Order } from './types';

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
