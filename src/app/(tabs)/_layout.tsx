import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/lib/theme';
import { useBrand, useSettings } from '@/lib/settings';
import { useCart } from '@/lib/cart';

export default function TabsLayout() {
  const brand = useBrand();
  const { settings, branch } = useSettings();
  const { count } = useCart();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: brand.primary },
        headerTintColor: brand.onPrimary,
        headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: brand.primary,
        tabBarInactiveTintColor: colors.muted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: settings?.name ?? 'Hotel',
          tabBarLabel: 'Stay',
          tabBarIcon: ({ color, size }) => <Ionicons name="bed-outline" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="dining"
        options={{
          title: settings?.roomServiceEnabled ? 'Dining & room service' : 'Dining',
          tabBarLabel: 'Dining',
          tabBarBadge: count > 0 ? count : undefined,
          tabBarIcon: ({ color, size }) => <Ionicons name="restaurant-outline" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="lounge"
        options={{
          title: 'Lounge',
          // Hidden for locations with nothing to reserve.
          href: branch?.hasLounge ? undefined : null,
          tabBarIcon: ({ color, size }) => <Ionicons name="wine-outline" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: 'My bookings',
          tabBarLabel: 'Bookings',
          tabBarIcon: ({ color, size }) => <Ionicons name="calendar-outline" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Account',
          tabBarIcon: ({ color, size }) => <Ionicons name="person-circle-outline" color={color as string} size={size} />,
        }}
      />
    </Tabs>
  );
}
