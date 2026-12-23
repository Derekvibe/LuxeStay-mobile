import { useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, ApiRequestError, formatMoney, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { addDays, formatDay, isoDay } from '@/lib/dates';
import type { LoungeSpace, Payment, Reservation } from '@/lib/types';
import { colors } from '@/lib/theme';
import { useBrand, useSettings } from '@/lib/settings';
import { useLoungeAvailability, useLoungeSpaces } from '@/lib/queries';
import { Button, notify, startCheckout, Stepper } from '@/components/ui';
import { largestParty, priceLine } from '@/lib/lounge';

/** The API takes reservations up to this many days ahead. */
const MAX_DAYS_AHEAD = 90;

function whatHappens(sp: LoungeSpace, partySize: number) {
  const due = sp.pricing === 'DEPOSIT' ? sp.price * partySize : sp.pricing === 'HIRE_FEE' ? sp.price : 0;
  const amount = formatMoney(due, sp.currency);
  if (sp.kind === 'PRIVATE') {
    return due > 0
      ? `Your request goes to the hotel. Once they approve it you have 48 hours to pay ${amount} to confirm.`
      : 'Your request goes to the hotel. You’ll see it confirmed in My bookings.';
  }
  return due > 0 ? `Pay ${amount} now to confirm.${sp.pricing === 'DEPOSIT' ? ' It comes off your bill on the day.' : ''}` : 'Your table is confirmed straight away.';
}

export default function ReserveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const brand = useBrand();
  const { branch } = useSettings();
  const { user } = useAuth();
  const qc = useQueryClient();
  const spaces = useLoungeSpaces(branch?.slug);
  const space = spaces.data?.find((sp) => sp.slug === id || sp.id === id);

  const [date, setDate] = useState(isoDay(0));
  const [party, setParty] = useState(2);
  const [time, setTime] = useState<string | null>(null);
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [occasion, setOccasion] = useState('');
  const [notes, setNotes] = useState('');

  const min = space?.minPartySize ?? 1;
  const max = space ? largestParty(space) : 1;
  const partySize = Math.min(max, Math.max(min, party));
  const slots = useLoungeAvailability(space?.id, date, partySize);
  const open = slots.data?.filter((sl) => sl.available) ?? [];
  const chosen = time && open.some((sl) => sl.time === time) ? time : null;

  const reserve = useMutation({
    mutationFn: () =>
      api<{ reservation: Reservation; payment: Payment | null }>(
        '/api/reservations',
        post({
          spaceId: space!.id,
          date,
          time: chosen,
          partySize,
          phone: phone.trim() || undefined,
          occasion: occasion.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      ),
    onSuccess: ({ reservation, payment }) => {
      qc.invalidateQueries({ queryKey: ['my-reservations'] });
      qc.invalidateQueries({ queryKey: ['lounge-availability'] });
      if (payment) {
        void startCheckout(payment);
        return;
      }
      router.replace('/bookings?tab=lounge');
      notify(reservation.status === 'REQUESTED' ? 'Request sent' : 'Reservation confirmed', `Your reference is ${reservation.reference}.`);
    },
    onError: (e) => {
      notify('Could not reserve', e instanceof ApiRequestError ? e.message : 'Please try again.');
      void slots.refetch();
    },
  });

  if (spaces.isLoading) return <View style={s.center}><ActivityIndicator size="large" color={brand.primary} /></View>;
  if (!space) {
    return (
      <View style={[s.center, { gap: 16, padding: 24 }]}>
        <Text style={s.muted}>This space isn’t taking reservations.</Text>
        <Button title="Back to the lounge" variant="outline" onPress={() => router.back()} />
      </View>
    );
  }

  const slotError = slots.error instanceof ApiRequestError ? slots.error.message : null;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: space.name }} />
      <Text style={s.price}>{priceLine(space)}</Text>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Stepper
          label="Date"
          value={formatDay(date)}
          onMinus={() => { setDate(addDays(date, -1)); setTime(null); }}
          minusDisabled={date <= isoDay(0)}
          onPlus={() => { setDate(addDays(date, 1)); setTime(null); }}
          plusDisabled={date >= isoDay(MAX_DAYS_AHEAD)}
        />
        <Stepper
          label="Guests"
          value={String(partySize)}
          onMinus={() => setParty(partySize - 1)}
          minusDisabled={partySize <= min}
          onPlus={() => setParty(partySize + 1)}
          plusDisabled={partySize >= max}
        />
      </View>

      <Text style={s.label}>Time</Text>
      {slots.isLoading ? (
        <ActivityIndicator color={brand.primary} />
      ) : slotError ? (
        <Text style={s.muted}>{slotError}</Text>
      ) : !open.length ? (
        <Text style={s.empty}>Nothing free for {partySize} on {formatDay(date)}. Try another day or a smaller party.</Text>
      ) : (
        <View style={s.slots} accessibilityRole="radiogroup">
          {slots.data!.map((sl) => {
            const on = chosen === sl.time;
            return (
              <Pressable
                key={sl.startMinute}
                accessibilityRole="radio"
                accessibilityState={{ checked: on, disabled: !sl.available }}
                disabled={!sl.available}
                onPress={() => setTime(sl.time)}
                style={[s.slot, on && { backgroundColor: brand.primary, borderColor: brand.primary }, !sl.available && { opacity: 0.35 }]}
              >
                <Text style={[s.slotText, on && { color: brand.onPrimary }]}>{sl.time}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <Text style={s.small}>Each sitting is {space.durationMinutes / 60} hours. Times are local to the hotel.</Text>

      <TextInput style={s.input} placeholder="Phone number" placeholderTextColor={colors.muted} keyboardType="phone-pad" value={phone} onChangeText={setPhone} maxLength={40} />
      <TextInput style={s.input} placeholder="Occasion (optional)" placeholderTextColor={colors.muted} value={occasion} onChangeText={setOccasion} maxLength={80} />
      <TextInput style={[s.input, { minHeight: 70, textAlignVertical: 'top' }]} placeholder="Notes: allergies, seating preference… (optional)" placeholderTextColor={colors.muted} value={notes} onChangeText={setNotes} maxLength={500} multiline />
      {space.terms ? <Text style={s.small}>{space.terms}</Text> : null}

      <Text style={s.muted}>{whatHappens(space, partySize)}</Text>
      {user ? (
        <Button
          title={chosen ? `${space.kind === 'PRIVATE' ? 'Send request' : 'Reserve'} · ${formatDay(date)}, ${chosen}` : 'Choose a time'}
          disabled={!chosen}
          loading={reserve.isPending}
          onPress={() => reserve.mutate()}
        />
      ) : (
        <Button title="Sign in to reserve" onPress={() => router.push('/login')} />
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  price: { fontSize: 15, fontWeight: '600', color: colors.text },
  label: { fontSize: 12, color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  muted: { fontSize: 14, color: colors.muted },
  small: { fontSize: 12, color: colors.muted },
  empty: { fontSize: 14, color: colors.muted, backgroundColor: colors.card, padding: 12, borderRadius: 12 },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { minWidth: 72, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: 'center' },
  slotText: { fontSize: 15, fontWeight: '600', color: colors.text },
  input: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, fontSize: 15, color: colors.text },
});
