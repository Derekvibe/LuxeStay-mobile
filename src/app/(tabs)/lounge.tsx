import { router } from 'expo-router';
import { ActivityIndicator, FlatList, Image, RefreshControl, StyleSheet, Text, View } from 'react-native';
import type { LoungeSpace } from '@/lib/types';
import { colors } from '@/lib/theme';
import { useBrand, useSettings } from '@/lib/settings';
import { useLoungeSpaces, useMyReservations } from '@/lib/queries';
import { largestParty, priceLine } from '@/lib/lounge';
import { Button, Card } from '@/components/ui';
import { LocationChips } from '@/components/LocationChips';
import { fullWidth } from '@/lib/images';

function SpaceCard({ space }: { space: LoungeSpace }) {
  const party = space.minPartySize === largestParty(space) ? `${space.minPartySize}` : `${space.minPartySize}–${largestParty(space)}`;
  return (
    <Card>
      {space.imageUrl ? <Image source={{ uri: fullWidth(space.imageUrl) }} style={s.image} accessibilityIgnoresInvertColors /> : null}
      <View style={{ padding: 14, gap: 6 }}>
        <View style={s.row}>
          <Text style={s.title}>{space.name}</Text>
          <Text style={s.kind}>{space.kind === 'PRIVATE' ? 'Private hire' : 'Tables'}</Text>
        </View>
        {space.description ? <Text style={s.muted}>{space.description}</Text> : null}
        <Text style={s.muted}>
          {space.openingTime} – {space.closingTime} · {space.durationMinutes / 60} h per sitting · {party} guests
        </Text>
        <Text style={s.price}>{priceLine(space)}</Text>
        <Button
          title={space.kind === 'PRIVATE' ? 'Request to book' : 'Reserve a table'}
          onPress={() => router.push({ pathname: '/lounge/[id]', params: { id: space.slug } })}
          style={{ marginTop: 6 }}
        />
      </View>
    </Card>
  );
}

export default function LoungeScreen() {
  const brand = useBrand();
  const { branch } = useSettings();
  const spaces = useLoungeSpaces(branch?.slug);
  const seated = useMyReservations().data?.find((r) => r.status === 'SEATED');

  return (
    <FlatList
      data={spaces.data ?? []}
      keyExtractor={(sp) => sp.id}
      contentContainerStyle={{ padding: 16, gap: 14, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={spaces.isRefetching} onRefresh={() => void spaces.refetch()} />}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          <LocationChips />
          <Text style={s.lead}>You don’t need a room to join us. Reserve a table for a meal or drinks, or hire a private space for your group.</Text>
          {seated && (
            <View style={[s.seated, { borderColor: brand.primary }]}>
              <Text style={s.title}>You’re seated{seated.tableLabel ? ` at table ${seated.tableLabel}` : ''}</Text>
              <Text style={s.muted}>Order from the Dining tab. It all goes on one table bill.</Text>
              <Button title="Open the menu" variant="accent" onPress={() => router.navigate('/dining')} style={{ minHeight: 44, marginTop: 6 }} />
            </View>
          )}
        </View>
      }
      ListEmptyComponent={
        spaces.isLoading ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={brand.primary} />
        ) : (
          <Text style={[s.muted, { textAlign: 'center', marginTop: 32 }]}>
            {spaces.error ? 'Couldn’t load the lounge. Pull to try again.' : `${branch?.name ?? 'This location'} doesn’t take lounge reservations yet.`}
          </Text>
        )
      }
      renderItem={({ item }) => <SpaceCard space={item} />}
    />
  );
}

const s = StyleSheet.create({
  image: { width: '100%', height: 150, backgroundColor: colors.border },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '700', color: colors.text, flexShrink: 1 },
  kind: { fontSize: 12, fontWeight: '700', color: colors.muted, backgroundColor: colors.background, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  muted: { fontSize: 14, color: colors.muted },
  price: { fontSize: 14, fontWeight: '600', color: colors.text },
  lead: { fontSize: 15, color: colors.text, lineHeight: 21 },
  seated: { backgroundColor: colors.card, borderWidth: 2, borderRadius: 16, padding: 14, gap: 4 },
});
