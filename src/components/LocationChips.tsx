import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useBrand, useSettings } from '@/lib/settings';
import { useCurrentStay } from '@/lib/queries';
import { colors } from '@/lib/theme';
import { shortPlace } from '@/lib/place';

/**
 * Location picker for guests. Hidden with a single location. A checked-in
 * guest is kept on their hotel so the menu and room service match their stay.
 */
export function LocationChips() {
  const { branches, branch, setBranch, multiLocation } = useSettings();
  const brand = useBrand();
  const { stay } = useCurrentStay();
  const staySlug = stay?.branch?.slug;

  useEffect(() => {
    if (staySlug && staySlug !== branch?.slug) setBranch(staySlug);
  }, [staySlug, branch?.slug, setBranch]);

  if (!multiLocation) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row} accessibilityRole="tablist" accessibilityLabel="Location">
      {branches.map((b) => {
        const active = b.slug === branch?.slug;
        return (
          <Pressable
            key={b.id}
            onPress={() => setBranch(b.slug)}
            disabled={!!staySlug && !active}
            accessibilityRole="tab"
            accessibilityState={{ selected: active, disabled: !!staySlug && !active }}
            style={[s.chip, active ? { backgroundColor: brand.primary, borderColor: brand.primary } : null, !!staySlug && !active && { opacity: 0.4 }]}
          >
            <Text style={[s.text, active && { color: brand.onPrimary }]}>
              {b.name}
              {shortPlace(b) ? `, ${shortPlace(b)}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  row: { gap: 8, paddingVertical: 2 },
  chip: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, minHeight: 36 },
  text: { fontSize: 14, fontWeight: '600', color: colors.text },
});
