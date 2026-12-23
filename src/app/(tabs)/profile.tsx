import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/lib/auth';
import { colors } from '@/lib/theme';
import { useBrand, useSettings } from '@/lib/settings';
import { Button } from '@/components/ui';

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const { settings } = useSettings();
  const brand = useBrand();

  if (!user) {
    return (
      <View style={[s.container, { justifyContent: 'center' }]}>
        <Text style={s.h1}>Welcome to {settings?.name ?? 'the hotel'}</Text>
        <Text style={s.muted}>Sign in or create an account to book rooms and manage your stays.</Text>
        <Button title="Sign in / Create account" onPress={() => router.push('/login')} />
      </View>
    );
  }

  return (
    <View style={s.container}>
      <View style={[s.avatar, { backgroundColor: brand.primary }]}>
        <Text style={[s.avatarText, { color: brand.onPrimary }]}>{user.name.slice(0, 1).toUpperCase()}</Text>
      </View>
      <Text style={s.h1}>{user.name}</Text>
      <Text style={s.muted}>{user.email}</Text>
      {settings && (
        <View style={s.info}>
          <Text style={s.infoTitle}>{settings.name}</Text>
          {settings.phone ? <Text style={s.infoLine}>{settings.phone}</Text> : null}
          {settings.email ? <Text style={s.infoLine}>{settings.email}</Text> : null}
          {settings.address ? <Text style={s.infoLine}>{settings.address}</Text> : null}
          {settings.location ? <Text style={s.infoLine}>{settings.location}</Text> : null}
          <Text style={s.infoLine}>Check-in from {settings.checkInTime} · Check-out by {settings.checkOutTime}</Text>
        </View>
      )}
      <View style={{ flex: 1 }} />
      <Button title="Sign out" variant="outline" onPress={() => void logout()} />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 12 },
  h1: { fontSize: 22, fontWeight: '800', color: colors.text },
  muted: { fontSize: 15, color: colors.muted, marginBottom: 8 },
  avatar: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 30, fontWeight: '800' },
  info: { backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 4, marginTop: 8 },
  infoTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  infoLine: { fontSize: 14, color: colors.muted },
});
