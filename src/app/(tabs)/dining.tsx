import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ActivityIndicator, Image, Pressable, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { api, ApiRequestError, formatMoney, post } from '@/lib/api';
import type { Order, Payment } from '@/lib/types';
import { colors } from '@/lib/theme';
import { useBrand, useSettings } from '@/lib/settings';
import { useCart } from '@/lib/cart';
import { useAuth } from '@/lib/auth';
import { useMenu, useMyOrders, useOrderTargets } from '@/lib/queries';
import { Button, confirmAction, notify, startCheckout, StatusPill } from '@/components/ui';
import { fit } from '@/lib/images';

const STEPS = ['RECEIVED', 'PREPARING', 'READY', 'ON_THE_WAY', 'DELIVERED'];

function OrderRow({ o }: { o: Order }) {
  const brand = useBrand();
  const qc = useQueryClient();
  const step = STEPS.indexOf(o.status);
  const err = (t: string) => (e: unknown) => notify(t, e instanceof ApiRequestError ? e.message : 'Please try again.');
  const cancel = useMutation({
    mutationFn: () => api(`/api/orders/${o.id}/cancel`, post()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-orders'] }),
    onError: err('Could not cancel'),
  });
  const pay = useMutation({
    mutationFn: () => api<{ payment: Payment }>(`/api/orders/${o.id}/pay`, post()).then((r) => r.payment),
    onSuccess: (p) => void startCheckout(p),
    onError: err('Could not start payment'),
  });
  return (
    <View style={s.order}>
      <View style={s.row}>
        <Text style={s.orderTitle} numberOfLines={2}>{o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</Text>
        <StatusPill status={o.status} />
      </View>
      {step >= 0 && (
        <View style={s.steps} accessibilityLabel={`Progress: step ${step + 1} of ${STEPS.length}`}>
          {STEPS.map((st, i) => <View key={st} style={[s.step, { backgroundColor: i <= step ? brand.primary : colors.border }]} />)}
        </View>
      )}
      <Text style={s.small}>{formatMoney(o.total, o.currency)} · {o.paymentMethod === 'ROOM_CHARGE' ? 'Charged to room' : o.paymentMethod === 'TABLE_BILL' ? 'On your table bill' : 'Online'} · {o.reference}</Text>
      {(o.status === 'PENDING_PAYMENT' || o.status === 'RECEIVED') && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {o.status === 'PENDING_PAYMENT' && <Button title="Pay now" onPress={() => pay.mutate()} loading={pay.isPending} style={{ flex: 1, minHeight: 40 }} />}
          <Button title="Cancel" variant="outline" onPress={() => confirmAction('Cancel order?', 'The kitchen hasn’t started it yet.', 'Cancel order', () => cancel.mutate())} loading={cancel.isPending} style={{ flex: 1, minHeight: 40 }} />
        </View>
      )}
    </View>
  );
}

export default function DiningScreen() {
  const brand = useBrand();
  const { settings, branch } = useSettings();
  const { user } = useAuth();
  const menu = useMenu(branch?.slug);
  const targets = useOrderTargets();
  const target = targets[0] ?? null;
  const orders = useMyOrders();
  const { add, lines, count, subtotal } = useCart();
  const canOrder = !!target;
  const here = new Set(targets.map((t) => (t.kind === 'TABLE' ? t.reservation.id : t.booking.id)));
  const live = (orders.data ?? []).filter(
    (o) => here.has(o.bookingId ?? '') || here.has(o.reservationId ?? '') || !['DELIVERED', 'CANCELLED'].includes(o.status),
  );

  if (menu.isLoading) return <View style={s.center}><ActivityIndicator size="large" color={brand.primary} /></View>;

  const sections = (menu.data ?? []).map((c) => ({ title: c.name, description: c.description, data: c.items }));

  return (
    <View style={{ flex: 1 }}>
      <SectionList
        sections={sections}
        keyExtractor={(i) => i.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ padding: 16, paddingBottom: count ? 100 : 24, gap: 10 }}
        refreshControl={<RefreshControl refreshing={menu.isRefetching} onRefresh={() => { void menu.refetch(); void orders.refetch(); }} />}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 6 }}>
            {(settings?.roomServiceEnabled || canOrder) && (
              <View style={[s.banner, canOrder && { borderColor: brand.primary }]}>
                <Text style={s.bannerText}>
                  {target
                    ? `Ordering to ${target.label}${targets.length > 1 ? ' (change it in your order)' : ''}`
                    : user
                      ? 'Room service opens once you’ve checked in.'
                      : 'Staying with us? Sign in after check-in to order to your room.'}
                </Text>
              </View>
            )}
            {live.length > 0 && (
              <View style={{ gap: 10 }}>
                <Text style={s.h2}>Your orders</Text>
                {live.map((o) => <OrderRow key={o.id} o={o} />)}
              </View>
            )}
          </View>
        }
        ListEmptyComponent={<Text style={s.muted}>The menu will be published soon.</Text>}
        renderSectionHeader={({ section }) => (
          <View style={{ marginTop: 14, marginBottom: 4 }}>
            <Text style={s.h2}>{section.title}</Text>
            {section.description ? <Text style={s.small}>{section.description}</Text> : null}
          </View>
        )}
        renderItem={({ item }) => {
          const qty = lines.find((l) => l.item.id === item.id)?.quantity ?? 0;
          return (
            <View style={[s.item, !item.isAvailable && { opacity: 0.55 }]}>
              {item.imageUrl ? <Image source={{ uri: fit(item.imageUrl, 72) }} style={s.itemImg} accessibilityIgnoresInvertColors /> : <View style={s.itemImg} />}
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.itemName}>{item.name}</Text>
                {item.description ? <Text style={s.small} numberOfLines={2}>{item.description}</Text> : null}
                <Text style={s.itemPrice}>{formatMoney(item.price)}{item.prepMinutes ? <Text style={s.small}> · ~{item.prepMinutes} min</Text> : null}</Text>
                {!item.isAvailable && <Text style={s.small}>Sold out today</Text>}
              </View>
              {canOrder && item.isAvailable && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${item.name}`}
                  onPress={() => add({ id: item.id, name: item.name, price: item.price })}
                  hitSlop={8}
                  style={[s.add, { backgroundColor: brand.primary }]}
                >
                  <Text style={[s.addText, { color: brand.onPrimary }]}>{qty ? `${qty} +` : '+'}</Text>
                </Pressable>
              )}
            </View>
          );
        }}
      />
      {canOrder && count > 0 && (
        <View style={s.cartBar}>
          <Button title={`View order (${count}) · ${formatMoney(subtotal)}`} onPress={() => router.push('/cart')} />
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  banner: { backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14 },
  bannerText: { fontSize: 14, fontWeight: '600', color: colors.text },
  h2: { fontSize: 19, fontWeight: '800', color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
  small: { fontSize: 12, color: colors.muted, fontWeight: '400' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 10 },
  itemImg: { width: 72, height: 72, borderRadius: 10, backgroundColor: colors.border },
  itemName: { fontSize: 15, fontWeight: '700', color: colors.text },
  itemPrice: { fontSize: 14, fontWeight: '700', color: colors.text },
  add: { minWidth: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  addText: { fontSize: 18, fontWeight: '800' },
  order: { backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 8 },
  orderTitle: { fontSize: 14, fontWeight: '700', color: colors.text, flex: 1 },
  steps: { flexDirection: 'row', gap: 4 },
  step: { flex: 1, height: 5, borderRadius: 3 },
  cartBar: { position: 'absolute', left: 16, right: 16, bottom: 16 },
});
