import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ActivityIndicator, FlatList, Image, Platform, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { api, ApiRequestError, formatMoney, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatDay, isoDay } from '@/lib/dates';
import type { Booking, Payment } from '@/lib/types';
import { colors } from '@/lib/theme';
import { useBrand, useSettings } from '@/lib/settings';
import { useMyBookings } from '@/lib/queries';
import { Button, confirmAction, notify, startCheckout, StatusPill } from '@/components/ui';

const ORDER = ['CHECKED_IN', 'PENDING', 'CONFIRMED', 'CHECKED_OUT', 'CANCELLED'];

function BookingCard({ b }: { b: Booking }) {
  const qc = useQueryClient();
  const { settings } = useSettings();
  const brand = useBrand();
  const f = b.folio;
  const active = ['PENDING', 'CONFIRMED', 'CHECKED_IN'].includes(b.status);
  const canPay = active && !!settings?.payments.online && !!f && f.balance > 0;
  const canCancel = (b.status === 'CONFIRMED' || b.status === 'PENDING') && b.checkIn > isoDay(0);
  const err = (title: string) => (e: unknown) => notify(title, e instanceof ApiRequestError ? e.message : 'Please try again.');

  const cancel = useMutation({
    mutationFn: () => api(`/api/bookings/${b.id}/cancel`, post()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-bookings'] }),
    onError: err('Could not cancel'),
  });
  const pay = useMutation({
    mutationFn: () => api<{ payment: Payment }>(`/api/bookings/${b.id}/pay`, post()).then((r) => r.payment),
    onSuccess: (p) => void startCheckout(p),
    onError: err('Could not start payment'),
  });

  return (
    <View style={s.card}>
      {b.room && <Image source={{ uri: b.room.imageUrl }} style={s.thumb} accessibilityIgnoresInvertColors />}
      <View style={{ padding: 14, gap: 8 }}>
        <View style={s.row}>
          <Text style={s.title}>{b.room?.name}</Text>
          <StatusPill status={b.status} />
        </View>
        <Text style={s.ref}>{b.reference}{b.roomNumber ? ` · Room ${b.roomNumber}` : ''}</Text>
        <Text style={s.muted}>
          {formatDay(b.checkIn)} → {formatDay(b.checkOut)} · {b.nights} night{b.nights > 1 ? 's' : ''} · {b.guests} guest{b.guests > 1 ? 's' : ''}
        </Text>
        {b.status === 'PENDING' && b.holdExpiresAt && (
          <Text style={s.warn}>Complete payment by {new Date(b.holdExpiresAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} to keep this room.</Text>
        )}
        {f && b.status !== 'CANCELLED' && (
          <View style={s.bill}>
            <View style={s.row}><Text style={s.muted}>Room</Text><Text style={s.value}>{formatMoney(f.room, b.currency)}</Text></View>
            {f.roomService > 0 && <View style={s.row}><Text style={s.muted}>Room service</Text><Text style={s.value}>{formatMoney(f.roomService, b.currency)}</Text></View>}
            {f.paid > 0 && <View style={s.row}><Text style={s.muted}>Paid</Text><Text style={s.value}>−{formatMoney(f.paid, b.currency)}</Text></View>}
            <View style={[s.row, s.billTotal]}>
              <Text style={s.totalLabel}>{f.balance > 0 ? 'Balance due' : 'Balance'}</Text>
              <Text style={[s.total, { color: brand.primary }]}>{formatMoney(f.balance, b.currency)}</Text>
            </View>
            {b.paymentState && <StatusPill status={b.paymentState} />}
          </View>
        )}
        {b.status === 'CANCELLED' && b.cancelReason && <Text style={s.muted}>{b.cancelReason}</Text>}
        {canPay && <Button title={b.status === 'PENDING' ? 'Complete payment' : `Pay ${formatMoney(f!.balance, b.currency)} now`} onPress={() => pay.mutate()} loading={pay.isPending} style={{ minHeight: 44 }} />}
        {b.status === 'CHECKED_IN' && settings?.roomServiceEnabled && (
          <Button title="Order room service" variant="accent" onPress={() => router.navigate('/dining')} style={{ minHeight: 44 }} />
        )}
        {canCancel && (
          <Button
            title="Cancel booking"
            variant="danger"
            loading={cancel.isPending}
            onPress={() => confirmAction('Cancel booking?', `${b.reference} will be cancelled. This can’t be undone.`, 'Cancel booking', () => cancel.mutate())}
            style={{ minHeight: 44 }}
          />
        )}
      </View>
    </View>
  );
}

export default function BookingsScreen() {
  const { user, isLoading: authLoading } = useAuth();
  const brand = useBrand();
  const { data, isLoading, refetch, isRefetching } = useMyBookings();

  if (authLoading || (user && isLoading)) return <View style={s.center}><ActivityIndicator size="large" color={brand.primary} /></View>;
  if (!user) {
    return (
      <View style={[s.center, { padding: 24, gap: 16 }]}>
        <Text style={s.title}>Sign in to see your bookings</Text>
        <Button title="Sign in" onPress={() => router.push('/login')} style={{ alignSelf: 'stretch' }} />
      </View>
    );
  }

  const sorted = [...(data ?? [])].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.checkIn.localeCompare(b.checkIn));

  return (
    <FlatList
      data={sorted}
      keyExtractor={(b) => b.id}
      contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
      ListEmptyComponent={
        <View style={[s.center, { gap: 12 }]}>
          <Text style={s.muted}>You have no bookings yet.</Text>
          <Button title="Browse rooms" onPress={() => router.navigate('/')} variant="outline" />
        </View>
      }
      renderItem={({ item }) => <BookingCard b={item} />}
    />
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  thumb: { width: '100%', height: 120, backgroundColor: colors.border },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '700', color: colors.text, flexShrink: 1 },
  ref: { fontSize: 12, color: colors.muted, fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) },
  muted: { fontSize: 14, color: colors.muted },
  value: { fontSize: 14, color: colors.text },
  warn: { fontSize: 13, color: colors.warnFg, backgroundColor: colors.warnBg, padding: 10, borderRadius: 8 },
  bill: { backgroundColor: colors.background, borderRadius: 10, padding: 12, gap: 6 },
  billTotal: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 6 },
  totalLabel: { fontSize: 15, fontWeight: '700', color: colors.text },
  total: { fontSize: 17, fontWeight: '800' },
});
