import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, ApiRequestError, formatMoney, post } from '@/lib/api';
import type { Order, Payment } from '@/lib/types';
import { colors } from '@/lib/theme';
import { useBrand, useSettings } from '@/lib/settings';
import { useCart } from '@/lib/cart';
import { useCurrentStay } from '@/lib/queries';
import { Button, notify, startCheckout, Stepper } from '@/components/ui';

export default function CartScreen() {
  const brand = useBrand();
  const { settings } = useSettings();
  const { stay } = useCurrentStay();
  const { lines, subtotal, setQuantity, clear } = useCart();
  const qc = useQueryClient();
  const [notes, setNotes] = useState('');
  const [method, setMethod] = useState<'ROOM_CHARGE' | 'ONLINE'>('ROOM_CHARGE');

  const place = useMutation({
    mutationFn: () =>
      api<{ order: Order; payment: Payment | null }>(
        '/api/orders',
        post({ bookingId: stay!.id, items: lines.map((l) => ({ menuItemId: l.item.id, quantity: l.quantity })), notes: notes.trim() || undefined, paymentMethod: method }),
      ),
    onSuccess: ({ order, payment }) => {
      clear();
      qc.invalidateQueries({ queryKey: ['my-orders'] });
      qc.invalidateQueries({ queryKey: ['my-bookings'] });
      router.back();
      if (payment) void startCheckout(payment);
      else notify('Order placed', `${order.reference} is on its way to the kitchen.`);
    },
    onError: (e) => notify('Could not place order', e instanceof ApiRequestError ? e.message : 'Please try again.'),
  });

  if (!stay || !lines.length) {
    return (
      <View style={s.center}>
        <Text style={s.muted}>{stay ? 'Your order is empty.' : 'Room service is available once you’ve checked in.'}</Text>
        <Button title="Back to menu" variant="outline" onPress={() => router.back()} />
      </View>
    );
  }

  const options: ['ROOM_CHARGE' | 'ONLINE', string][] = [['ROOM_CHARGE', 'Charge to my room'], ...(settings?.payments.online ? [['ONLINE', 'Pay now online'] as ['ONLINE', string]] : [])];

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
      <Text style={s.muted}>Delivering to room {stay.roomNumber ?? '—'}</Text>
      {lines.map((l) => (
        <View key={l.item.id} style={{ gap: 6 }}>
          <View style={s.row}><Text style={s.name}>{l.item.name}</Text><Text style={s.name}>{formatMoney(l.item.price * l.quantity)}</Text></View>
          <Stepper label="Quantity" value={String(l.quantity)} onMinus={() => setQuantity(l.item.id, l.quantity - 1)} onPlus={() => setQuantity(l.item.id, l.quantity + 1)} plusDisabled={l.quantity >= 20} />
        </View>
      ))}
      <TextInput style={s.input} placeholder="Notes for the kitchen (allergies, cutlery…)" placeholderTextColor={colors.muted} value={notes} onChangeText={setNotes} maxLength={300} multiline />
      <View style={{ gap: 8 }} accessibilityRole="radiogroup">
        {options.map(([value, label]) => (
          <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: method === value }} onPress={() => setMethod(value)} style={[s.option, method === value && { borderColor: brand.primary, borderWidth: 2 }]}>
            <Text style={s.name}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={[s.row, s.total]}><Text style={s.totalText}>Total</Text><Text style={s.totalText}>{formatMoney(subtotal)}</Text></View>
      <Button title={method === 'ONLINE' ? 'Continue to payment' : 'Place order'} onPress={() => place.mutate()} loading={place.isPending} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  muted: { fontSize: 14, color: colors.muted, textAlign: 'center' },
  name: { fontSize: 15, fontWeight: '600', color: colors.text },
  input: { minHeight: 70, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, fontSize: 15, color: colors.text, textAlignVertical: 'top' },
  option: { backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14 },
  total: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 },
  totalText: { fontSize: 18, fontWeight: '800', color: colors.text },
});
