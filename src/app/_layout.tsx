import { useEffect } from 'react';
import { router, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '@/lib/auth';
import { CartProvider } from '@/lib/cart';
import { SettingsProvider, useBrand } from '@/lib/settings';
import { colors } from '@/lib/theme';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } });

/**
 * Sends people where they belong: anyone with a temporary password to the
 * change-password screen, staff to staff mode (they never see guest screens).
 */
function useRoleRouting() {
  const { user, isLoading } = useAuth();
  const segments = useSegments();
  const here = segments[0] ?? '';
  useEffect(() => {
    if (isLoading || !user) return;
    if (user.mustChangePassword) {
      if (here !== 'change-password') router.replace('/change-password');
    } else if (user.role === 'STAFF' && here !== 'staff' && here !== 'change-password') {
      router.replace('/staff');
    }
  }, [user, isLoading, here]);
}

function AppStack() {
  const brand = useBrand();
  useRoleRouting();
  return (
    <>
      <StatusBar style={brand.onPrimary === '#FFFFFF' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: brand.primary },
          headerTintColor: brand.onPrimary,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="room/[id]" options={{ title: 'Room details' }} />
        <Stack.Screen name="lounge/[id]" options={{ title: 'Reserve' }} />
        <Stack.Screen name="pay/[reference]" options={{ title: 'Payment' }} />
        <Stack.Screen name="cart" options={{ title: 'Your order', presentation: 'modal' }} />
        <Stack.Screen name="login" options={{ title: 'Sign in', presentation: 'modal' }} />
        <Stack.Screen name="change-password" options={{ title: 'Password' }} />
        <Stack.Screen name="staff" options={{ title: 'Staff' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
        <AuthProvider>
          <CartProvider>
            <AppStack />
          </CartProvider>
        </AuthProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
}
