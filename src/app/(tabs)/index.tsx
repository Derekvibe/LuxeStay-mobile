import { useQuery } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { ActivityIndicator, FlatList, Image, ImageBackground, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { api, ApiRequestError, API_URL, formatMoney } from '@/lib/api';
import type { Room } from '@/lib/types';
import { colors } from '@/lib/theme';
import { useBrand, useSettings } from '@/lib/settings';
import { useCurrentStay } from '@/lib/queries';
import { Button } from '@/components/ui';
import { LocationChips } from '@/components/LocationChips';
import { fullWidth } from '@/lib/images';

function Hero() {
  const { settings } = useSettings();
  const brand = useBrand();
  const { stay } = useCurrentStay();
  const content = (
    <View style={s.heroOverlay}>
      <Text style={s.heroEyebrow}>Welcome to {settings?.name ?? 'the hotel'}</Text>
      <Text style={s.heroTitle}>{settings?.tagline || settings?.name || ''}</Text>
      {settings && <Text style={s.heroMeta}>Check-in from {settings.checkInTime} · Check-out by {settings.checkOutTime}</Text>}
    </View>
  );
  return (
    <View style={{ gap: 16, marginBottom: 8 }}>
      <LocationChips />
      {settings?.heroImageUrl ? (
        <ImageBackground source={{ uri: fullWidth(settings.heroImageUrl) }} style={s.hero} imageStyle={{ borderRadius: 20 }} accessibilityIgnoresInvertColors>
          {content}
        </ImageBackground>
      ) : (
        <View style={[s.hero, { backgroundColor: brand.primary }]}>{content}</View>
      )}
      {stay && (
        <View style={[s.stayCard, { borderColor: brand.primary }]}>
          <Text style={s.stayTitle}>You’re checked in · Room {stay.roomNumber ?? '—'}</Text>
          <Text style={s.muted}>{settings?.roomServiceEnabled ? 'Hungry? Order to your room from the Dining tab.' : 'Enjoy your stay.'}</Text>
        </View>
      )}
      <Text style={s.h2}>Rooms & suites</Text>
    </View>
  );
}

export default function StayScreen() {
  const brand = useBrand();
  const { branch } = useSettings();
  const slug = branch?.slug;
  const { data, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ['rooms', slug],
    enabled: !!slug,
    queryFn: () => api<{ rooms: Room[] }>(`/api/rooms?branch=${encodeURIComponent(slug!)}`).then((r) => r.rooms),
  });

  if (isLoading || !slug) {
    return <View style={s.center}><ActivityIndicator size="large" color={brand.primary} /></View>;
  }
  if (error) {
    return (
      <View style={[s.center, { padding: 24, gap: 12 }]}>
        <Text style={s.errorTitle}>Can&apos;t load rooms</Text>
        <Text style={s.muted}>{error instanceof ApiRequestError ? error.message : `Could not reach the server at ${API_URL}.`}</Text>
        <Button title="Try again" onPress={() => void refetch()} variant="outline" />
      </View>
    );
  }

  return (
    <FlatList
      data={data}
      keyExtractor={(r) => r.id}
      contentContainerStyle={{ padding: 16, gap: 16 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
      ListHeaderComponent={<Hero />}
      ListEmptyComponent={<Text style={s.muted}>Rooms will be listed here soon.</Text>}
      renderItem={({ item }) => (
        <Link href={{ pathname: '/room/[id]', params: { id: item.slug } }} asChild>
          <Pressable style={({ pressed }) => [s.card, pressed && { opacity: 0.9 }]} accessibilityRole="button" accessibilityLabel={`${item.name}, ${formatMoney(item.pricePerNight, item.currency)} per night`}>
            <Image source={{ uri: fullWidth(item.imageUrl) }} style={s.image} accessibilityIgnoresInvertColors />
            <View style={s.cardBody}>
              <View style={s.row}>
                <Text style={s.title}>{item.name}</Text>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[s.price, { color: brand.primary }]}>{formatMoney(item.pricePerNight, item.currency)}</Text>
                  <Text style={s.small}>per night</Text>
                </View>
              </View>
              <Text style={s.muted} numberOfLines={2}>{item.description}</Text>
              <Text style={s.small}>
                Up to {item.capacity} guests{item.bedType ? ` · ${item.bedType}` : ''}{item.sizeSqm ? ` · ${item.sizeSqm} m²` : ''}
              </Text>
            </View>
          </Pressable>
        </Link>
      )}
    />
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hero: { minHeight: 220, borderRadius: 20, overflow: 'hidden', justifyContent: 'flex-end' },
  heroOverlay: { padding: 20, gap: 6, backgroundColor: 'rgba(0,0,0,0.42)', flex: 1, justifyContent: 'flex-end' },
  heroEyebrow: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase' },
  heroTitle: { color: '#fff', fontSize: 28, fontWeight: '800', lineHeight: 32 },
  heroMeta: { color: 'rgba(255,255,255,0.85)', fontSize: 13 },
  stayCard: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 2, padding: 16, gap: 4 },
  stayTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  h2: { fontSize: 20, fontWeight: '800', color: colors.text },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  small: { color: colors.muted, fontSize: 12 },
  errorTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  card: { backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  image: { width: '100%', aspectRatio: 16 / 10, backgroundColor: colors.border },
  cardBody: { padding: 16, gap: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, flex: 1 },
  price: { fontSize: 18, fontWeight: '800' },
});
