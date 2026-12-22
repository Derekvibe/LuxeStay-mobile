import { useState } from 'react';
import { router } from 'expo-router';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '@/lib/auth';
import { colors } from '@/lib/theme';
import { useBrand, useSettings } from '@/lib/settings';
import { Button } from '@/components/ui';

export default function LoginScreen() {
  const { login, register } = useAuth();
  const { settings } = useSettings();
  const brand = useBrand();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setError(null);
    if (!email.trim() || !password || (mode === 'signup' && !name.trim())) {
      setError('Please fill in all fields.');
      return;
    }
    if (mode === 'signup' && (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))) {
      setError('Password must be at least 8 characters and include a letter and a number.');
      return;
    }
    setLoading(true);
    const result = mode === 'signin' ? await login(email.trim(), password) : await register(name.trim(), email.trim(), password);
    setLoading(false);
    if (result.ok) {
      // Staff and first-time sign-ins are redirected by the root layout.
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } else {
      setError(result.error);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
        <Text style={[s.brand, { color: brand.primary }]}>{settings?.name ?? 'Welcome'}</Text>
        <View style={s.tabs}>
          {(['signin', 'signup'] as const).map((m) => (
            <Pressable key={m} onPress={() => setMode(m)} style={[s.tab, mode === m && s.tabActive]} accessibilityRole="tab">
              <Text style={[s.tabText, mode === m && { color: colors.text }]}>{m === 'signin' ? 'Sign in' : 'Create account'}</Text>
            </Pressable>
          ))}
        </View>

        {mode === 'signup' && (
          <TextInput style={s.input} placeholder="Full name" placeholderTextColor={colors.muted} value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
        )}
        <TextInput
          style={s.input}
          placeholder="Email"
          placeholderTextColor={colors.muted}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
        />
        <TextInput
          style={s.input}
          placeholder={mode === 'signup' ? 'Password (8+ chars, incl. a number)' : 'Password'}
          placeholderTextColor={colors.muted}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          textContentType={mode === 'signup' ? 'newPassword' : 'password'}
          onSubmitEditing={submit}
        />
        {error && <Text style={s.error}>{error}</Text>}
        <Button title={mode === 'signin' ? 'Sign in' : 'Create account'} onPress={submit} loading={loading} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { padding: 24, gap: 14 },
  brand: { fontSize: 30, fontWeight: '800', textAlign: 'center', marginVertical: 12 },
  tabs: { flexDirection: 'row', backgroundColor: colors.border, borderRadius: 12, padding: 4 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
  tabActive: { backgroundColor: colors.card },
  tabText: { fontWeight: '600', color: colors.muted },
  input: {
    height: 50,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.text,
  },
  error: { color: colors.danger },
});
