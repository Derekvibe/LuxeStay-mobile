import { ActivityIndicator, Alert, Linking, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { colors, statusStyle } from '@/lib/theme';
import { useBrand } from '@/lib/settings';
import type { Payment } from '@/lib/types';

export function Button({
  title,
  onPress,
  disabled,
  loading,
  variant = 'primary',
  style,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'accent' | 'outline' | 'danger';
  style?: ViewStyle;
}) {
  const brand = useBrand();
  const isDisabled = disabled || loading;
  const bg = variant === 'primary' ? brand.primary : variant === 'accent' ? brand.accent : colors.card;
  const fg = variant === 'primary' ? brand.onPrimary : variant === 'accent' ? brand.onAccent : variant === 'danger' ? colors.danger : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg },
        (variant === 'outline' || variant === 'danger') && { borderWidth: 1, borderColor: variant === 'danger' ? colors.danger : colors.border },
        (pressed || isDisabled) && { opacity: isDisabled ? 0.5 : 0.85 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[styles.btnText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Stepper({
  label,
  value,
  onMinus,
  onPlus,
  minusDisabled,
  plusDisabled,
}: {
  label: string;
  value: string;
  onMinus: () => void;
  onPlus: () => void;
  minusDisabled?: boolean;
  plusDisabled?: boolean;
}) {
  const brand = useBrand();
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepperRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Decrease ${label}`} onPress={onMinus} disabled={minusDisabled} hitSlop={8} style={[styles.stepBtn, minusDisabled && { opacity: 0.35 }]}>
          <Text style={[styles.stepBtnText, { color: brand.primary }]}>−</Text>
        </Pressable>
        <Text style={styles.stepperValue} accessibilityLiveRegion="polite">{value}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Increase ${label}`} onPress={onPlus} disabled={plusDisabled} hitSlop={8} style={[styles.stepBtn, plusDisabled && { opacity: 0.35 }]}>
          <Text style={[styles.stepBtnText, { color: brand.primary }]}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function StatusPill({ status }: { status: string }) {
  const c = statusStyle(status);
  return (
    <View style={[styles.pill, { backgroundColor: c.bg }]}>
      <Text style={[styles.pillText, { color: c.fg }]}>{c.label}</Text>
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Cross-platform alert (Alert.alert is a no-op on web). */
export function notify(title: string, message?: string) {
  if (Platform.OS === 'web') window.alert(message ? `${title}\n\n${message}` : title);
  else Alert.alert(title, message);
}

export function confirmAction(title: string, message: string, confirmLabel: string, onYes: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Not now', style: 'cancel' },
    { text: confirmLabel, style: 'destructive', onPress: onYes },
  ]);
}

/** Opens a real provider's https checkout if there is one, then shows the status screen. */
export async function startCheckout(payment: Payment) {
  if (payment.checkoutUrl?.startsWith('https://')) {
    await Linking.openURL(payment.checkoutUrl).catch(() => undefined);
  }
  router.push({ pathname: '/pay/[reference]', params: { reference: payment.reference } });
}

export const styles = StyleSheet.create({
  btn: { minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  btnText: { fontSize: 16, fontWeight: '700' },
  stepper: { flex: 1, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 12 },
  stepperLabel: { fontSize: 12, color: colors.muted, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepperValue: { fontSize: 15, fontWeight: '600', color: colors.text, flexShrink: 1, textAlign: 'center' },
  stepBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { fontSize: 20, fontWeight: '600' },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  pillText: { fontSize: 12, fontWeight: '700' },
  card: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
});
