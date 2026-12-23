import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { api, ApiRequestError, formatMoney } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { addDays, formatDay, isoDay } from '@/lib/dates';
import type { Booking, Payment, Quote, Room } from '@/lib/types';
import { useBrand, useSettings } from '@/lib/settings';
import { colors } from '@/lib/theme';
import { Button, notify, startCheckout, Stepper } from '@/components/ui';
import { fit } from '@/lib/images';

const MAX_NIGHTS = 30;

export default function RoomDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { settings, branch, setBranch } = useSettings();
  const brand = useBrand();
  const { width } = useWindowDimensions();
  const qc = useQueryClient();
  const online = !!settings?.payments.online;
  const atHotel = settings?.payments.payAtHotel ?? true;
  const [chosen, setMethod] = useState<'ONLINE' | 'PAY_AT_HOTEL' | null>(null);
  // Fall back to whatever the hotel allows if the choice isn't (or is no longer) available.
  const allowed = (m: 'ONLINE' | 'PAY_AT_HOTEL') => (m === 'ONLINE' ? online : atHotel);
  const method = chosen && allowed(chosen) ? chosen : online ? 'ONLINE' : 'PAY_AT_HOTEL';

  const [checkIn, setCheckIn] = useState(isoDay(1));
  const [nights, setNights] = useState(1);
  const [guests, setGuests] = useState(1);
  const [requests, setRequests] = useState('');
  const checkOut = addDays(checkIn, nights);

  const room = useQuery({
    queryKey: ['room', id],
    queryFn: () => api<{ room: Room }>(`/api/rooms/${encodeURIComponent(id)}`).then((r) => r.room),
  });

  // A room belongs to one location: show that location's times and policies.
  const roomBranch = room.data?.branch?.slug;
  useEffect(() => {
    if (roomBranch && roomBranch !== branch?.slug) setBranch(roomBranch);
  }, [roomBranch, branch?.slug, setBranch]);

  const quote = useQuery({
    queryKey: ['quote', id, checkIn, checkOut, guests],
    enabled: !!room.data,
    retry: false,
    queryFn: () => api<Quote>(`/api/rooms/${encodeURIComponent(id)}/availability?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`),
  });

  const book = useMutation({
    mutationFn: () =>
      api<{ booking: Booking; payment: Payment | null }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({ roomId: room.data!.id, checkIn, checkOut, guests, paymentMethod: method, specialRequests: requests.trim() || undefined }),
      }),
    onSuccess: ({ booking, payment }) => {
      qc.invalidateQueries({ queryKey: ['my-bookings'] });
      qc.invalidateQueries({ queryKey: ['quote'] });
      if (payment) {
        void startCheckout(payment);
        return;
      }
      notify('Booking confirmed', `Your reference is ${booking.reference}. Pay at the hotel when you arrive.`);
      router.replace('/bookings');
    },
    onError: (e) => notify('Booking failed', e instanceof ApiRequestError ? e.message : 'Please try again.'),
  });

  if (room.isLoading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={brand.primary} />
      </View>
    );
  }
  if (!room.data) {
    return (
      <View style={s.center}>
        <Text style={s.muted}>Room not found.</Text>
      </View>
    );
  }

  const r = room.data;
  const quoteError = quote.error instanceof ApiRequestError ? quote.error.message : null;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: r.name }} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} accessibilityLabel="Room photos">
          {[r.imageUrl, ...r.gallery.filter((g) => g !== r.imageUrl)].map((uri) => (
            <Image key={uri} source={{ uri: fit(uri, width) }} style={[s.hero, { width }]} accessibilityIgnoresInvertColors />
          ))}
        </ScrollView>
        <View style={s.body}>
          <View style={s.row}>
            <Text style={s.h1}>{r.name}</Text>
            <Text style={[s.price, { color: brand.primary }]}>
              {formatMoney(r.pricePerNight, r.currency)}
              <Text style={s.small}> / night</Text>
            </Text>
          </View>
          <Text style={s.muted}>{r.description}</Text>
          <View style={s.features}>
            {r.features.map((f) => (
              <View key={f} style={s.feature}>
                <Text style={s.featureText}>✓ {f}</Text>
              </View>
            ))}
          </View>

          <Text style={s.h2}>Your stay</Text>
          <View style={s.row}>
            <Stepper
              label="Check-in"
              value={formatDay(checkIn)}
              onMinus={() => setCheckIn(addDays(checkIn, -1))}
              minusDisabled={checkIn <= isoDay(0)}
              onPlus={() => setCheckIn(addDays(checkIn, 1))}
            />
          </View>
          <View style={[s.row, { gap: 12 }]}>
            <Stepper
              label="Nights"
              value={String(nights)}
              onMinus={() => setNights(nights - 1)}
              minusDisabled={nights <= 1}
              onPlus={() => setNights(nights + 1)}
              plusDisabled={nights >= MAX_NIGHTS}
            />
            <Stepper
              label="Guests"
              value={String(guests)}
              onMinus={() => setGuests(guests - 1)}
              minusDisabled={guests <= 1}
              onPlus={() => setGuests(guests + 1)}
              plusDisabled={guests >= r.capacity}
            />
          </View>
          <Text style={s.small}>
            Check-out {formatDay(checkOut, { weekday: 'long', month: 'long', day: 'numeric' })}
          </Text>

          {online && atHotel && (
            <View style={{ gap: 8 }} accessibilityRole="radiogroup">
              <Text style={s.h2}>Payment</Text>
              {([
                ['ONLINE', 'Pay now', `Secure online payment. The room is held for ${settings?.payments.holdMinutes ?? 30} min while you pay.`],
                ['PAY_AT_HOTEL', 'Pay at the hotel', 'Confirmed now, pay when you arrive.'],
              ] as const).map(([value, title, hint]) => (
                <Pressable
                  key={value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: method === value }}
                  onPress={() => setMethod(value)}
                  style={[s.option, method === value && { borderColor: brand.primary, borderWidth: 2 }]}
                >
                  <View style={[s.radio, { borderColor: method === value ? brand.primary : colors.border }]}>
                    {method === value && <View style={[s.radioDot, { backgroundColor: brand.primary }]} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.optionTitle}>{title}</Text>
                    <Text style={s.small}>{hint}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}

          <TextInput
            style={s.input}
            placeholder="Special requests (optional)"
            placeholderTextColor={colors.muted}
            value={requests}
            onChangeText={setRequests}
            maxLength={500}
            multiline
          />

          <View style={s.summary}>
            {quote.isLoading ? (
              <ActivityIndicator color={brand.primary} />
            ) : quoteError ? (
              <Text style={s.error}>{quoteError}</Text>
            ) : quote.data ? (
              <>
                <View style={s.row}>
                  <Text style={s.muted}>
                    {formatMoney(quote.data.pricePerNight, r.currency)} × {quote.data.nights} night{quote.data.nights > 1 ? 's' : ''}
                  </Text>
                  <Text style={s.total}>{formatMoney(quote.data.totalPrice, r.currency)}</Text>
                </View>
                <Text style={quote.data.available ? s.ok : s.error}>
                  {quote.data.available
                    ? quote.data.unitsLeft <= 2
                      ? `Only ${quote.data.unitsLeft} left for these dates`
                      : 'Available'
                    : 'Not available for these dates'}
                </Text>
              </>
            ) : null}
          </View>

          {user ? (
            <Button
              title={method === 'ONLINE' ? 'Continue to payment' : 'Confirm booking'}
              onPress={() => book.mutate()}
              loading={book.isPending}
              disabled={!quote.data?.available}
            />
          ) : (
            <Button title="Sign in to book" onPress={() => router.push('/login')} />
          )}
          {settings?.cancellationPolicy ? <Text style={s.small}>{settings.cancellationPolicy}</Text> : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hero: { aspectRatio: 4 / 3, backgroundColor: colors.border },
  option: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14 },
  optionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  body: { padding: 16, gap: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  h1: { fontSize: 24, fontWeight: '800', color: colors.text, flex: 1 },
  h2: { fontSize: 18, fontWeight: '700', color: colors.text, marginTop: 8 },
  price: { fontSize: 20, fontWeight: '800' },
  small: { fontSize: 12, color: colors.muted, fontWeight: '400' },
  muted: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  features: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  feature: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  featureText: { fontSize: 13, color: colors.text },
  input: {
    minHeight: 70,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    fontSize: 15,
    color: colors.text,
    textAlignVertical: 'top',
  },
  summary: { backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 8 },
  total: { fontSize: 20, fontWeight: '800', color: colors.text },
  ok: { color: colors.success, fontWeight: '600' },
  error: { color: colors.danger, fontWeight: '600' },
});
