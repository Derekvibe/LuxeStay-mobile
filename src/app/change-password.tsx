import { useState } from 'react';
import { router } from 'expo-router';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { useAuth } from '@/lib/auth';
import { colors } from '@/lib/theme';
import { Button } from '@/components/ui';

/** First sign-in with a temporary password (or a voluntary change). */
export default function ChangePasswordScreen() {
  const { user, changePassword, logout } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const forced = !!user?.mustChangePassword;

  const submit = async () => {
    setError(null);
    if (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) return setError('Use at least 8 characters with letters and numbers.');
    if (next !== confirm) return setError('The two new passwords don’t match.');
    setLoading(true);
    const result = await changePassword(current, next);
    setLoading(false);
    if (!result.ok) return setError(result.error);
    router.replace(user?.role === 'STAFF' ? '/staff' : '/');
  };

  const field = (placeholder: string, value: string, set: (v: string) => void, kind: 'current' | 'new') => (
    <TextInput
      style={s.input}
      placeholder={placeholder}
      placeholderTextColor={colors.muted}
      value={value}
      onChangeText={set}
      secureTextEntry
      autoCapitalize="none"
      autoComplete={kind === 'current' ? 'current-password' : 'new-password'}
      textContentType={kind === 'current' ? 'password' : 'newPassword'}
    />
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
        <Text style={s.h1}>Choose your password</Text>
        <Text style={s.muted}>
          {forced
            ? `Welcome, ${user?.name.split(' ')[0] ?? ''}. Replace the temporary password you were given with one only you know.`
            : 'Changing it signs you out on your other devices.'}
        </Text>
        {field(forced ? 'Temporary password' : 'Current password', current, setCurrent, 'current')}
        {field('New password (8+ chars, letters and numbers)', next, setNext, 'new')}
        {field('Repeat new password', confirm, setConfirm, 'new')}
        {error && <Text style={s.error}>{error}</Text>}
        <Button title="Save new password" onPress={submit} loading={loading} />
        {forced && <Button title="Sign out" variant="outline" onPress={() => void logout().then(() => router.replace('/'))} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { padding: 24, gap: 14 },
  h1: { fontSize: 24, fontWeight: '800', color: colors.text },
  muted: { fontSize: 15, color: colors.muted, lineHeight: 21 },
  input: { height: 50, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, fontSize: 16, color: colors.text },
  error: { color: colors.danger },
});
