import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api, ApiRequestError, formatMoney, post } from '@/lib/api';
import type { Payment } from '@/lib/types';
import { colors } from '@/lib/theme';
import { useBrand, useSettings } from '@/lib/settings';
import { Button, notify } from '@/components/ui';

/** Payment status. In test mode it also simulates the provider's answer. */
export default function PayScreen() {
  const { reference } = useLocalSearchParams<{ reference: string }>();
  const { settings } = useSettings();
  const brand = useBrand();
  const qc = useQueryClient();
  const valid = /^PAY-[A-Z0-9]{12}$/.test(reference ?? '');

  const { data: payment, isLoading, error } = useQuery({
    queryKey: ['payment', reference],
    enabled: valid,
    retry: false,
    refetchInterval: (q) => (q.state.data?.status === 'PENDING' ? 4000 : false),
    queryFn: () => api<{ payment: Payment }>(`/api/payments/${reference}`).then((r) => r.payment),
  });

  const simulate = useMutation({
    mutationFn: (outcome: 'success' | 'failure') =>
      api<{ payment: Payment }>(`/api/payments/${reference}/simulate`, post({ outcome })).then((r) => r.payment),
    onSuccess: (p) => {
      qc.setQueryData(['payment', reference], p);
      qc.invalidateQueries({ queryKey: ['my-bookings'] });
      qc.invalidateQueries({ queryKey: ['my-orders'] });
      qc.invalidateQueries({ queryKey: ['my-reservations'] });
    },
    onError: (e) => notify('Payment error', e instanceof ApiRequestError ? e.message : 'Please try again.'),
  });

  if (!valid || error) {
    return (
      <View style={s.center}>
        <Text style={s.h1}>Payment not found</Text>
        <Button title="My bookings" onPress={() => router.replace('/bookings')} />
      </View>
    );
  }
  if (isLoading || !payment) return <View style={s.center}><ActivityIndicator size="large" color={brand.primary} /></View>;

  const back = () => router.replace(payment.purpose === 'ORDER' ? '/dining' : payment.purpose === 'RESERVATION' ? '/bookings?tab=lounge' : '/bookings');
  const what = payment.purpose === 'ORDER' ? 'Food & drink order' : payment.purpose === 'RESERVATION' ? 'Lounge reservation' : 'Room booking';

  return (
    <View style={s.container}>
      <View style={s.card}>
        <Text style={s.muted}>{what} · {settings?.name}</Text>
        <Text style={s.amount}>{formatMoney(payment.amount, payment.currency)}</Text>
        <Text style={s.ref}>{payment.reference}</Text>
      </View>

      {payment.status === 'SUCCEEDED' && (
        <View style={s.result}>
          <Ionicons name="checkmark-circle" size={56} color={colors.success} />
          <Text style={s.h1}>Payment received</Text>
          <Text style={s.mutedCenter}>{payment.purpose === 'ORDER' ? 'Your order has gone to the kitchen.' : payment.purpose === 'RESERVATION' ? 'Your reservation is up to date. See you soon.' : 'Your booking is confirmed.'}</Text>
          <Button title="Done" onPress={back} style={{ alignSelf: 'stretch' }} />
        </View>
      )}

      {(payment.status === 'FAILED' || payment.status === 'CANCELLED') && (
        <View style={s.result}>
          <Ionicons name="close-circle" size={56} color={colors.danger} />
          <Text style={s.h1}>{payment.status === 'FAILED' ? 'Payment declined' : 'Payment cancelled'}</Text>
          <Text style={s.mutedCenter}>No money was taken. You can try again from {payment.purpose === 'ORDER' ? 'Dining' : 'My bookings'}.</Text>
          <Button title="Back" onPress={back} variant="outline" style={{ alignSelf: 'stretch' }} />
        </View>
      )}

      {payment.status === 'PENDING' &&
        (payment.provider === 'test' && settings?.payments.testMode ? (
          <View style={{ gap: 12 }}>
            <View style={s.testBanner}>
              <Text style={s.testText}><Text style={{ fontWeight: '800' }}>Test mode.</Text> No real card is charged.</Text>
            </View>
            <Button title="Simulate successful payment" onPress={() => simulate.mutate('success')} loading={simulate.isPending} />
            <Button title="Simulate declined card" variant="outline" onPress={() => simulate.mutate('failure')} disabled={simulate.isPending} />
          </View>
        ) : (
          <View style={s.result}>
            <ActivityIndicator color={brand.primary} />
            <Text style={s.mutedCenter}>Waiting for the payment provider… this screen updates automatically.</Text>
          </View>
        ))}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, padding: 20, gap: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  card: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 20, gap: 4 },
  amount: { fontSize: 36, fontWeight: '800', color: colors.text },
  ref: { fontSize: 12, color: colors.muted, fontFamily: 'monospace' },
  h1: { fontSize: 22, fontWeight: '800', color: colors.text, textAlign: 'center' },
  muted: { fontSize: 14, color: colors.muted },
  mutedCenter: { fontSize: 14, color: colors.muted, textAlign: 'center' },
  result: { alignItems: 'center', gap: 12 },
  testBanner: { backgroundColor: colors.warnBg, borderRadius: 12, padding: 14 },
  testText: { color: colors.warnFg, fontSize: 14 },
});
