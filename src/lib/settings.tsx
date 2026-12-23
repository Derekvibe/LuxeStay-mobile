import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { api, setCurrency } from './api';
import { DEFAULT_BRAND, onColor } from './theme';
import type { Branch, BrandSettings, HotelSettings } from './types';

/**
 * The company's name, colours and locations, loaded from the API so a single
 * app build can be rebranded from the console. Rooms, menu, times, currency
 * and contact details belong to a location: `settings` merges the brand with
 * the location the guest has chosen.
 */
interface Brand {
  primary: string;
  onPrimary: string;
  accent: string;
  onAccent: string;
}

interface SettingsValue {
  settings: HotelSettings | null;
  brand: Brand;
  branches: Branch[];
  branch: Branch | null;
  setBranch: (slug: string) => void;
  multiLocation: boolean;
  refetch: () => void;
}

const LOCATION_KEY = 'hotel.location';
const store = {
  get: async () => (Platform.OS === 'web' ? null : SecureStore.getItemAsync(LOCATION_KEY).catch(() => null)),
  set: (v: string) => {
    if (Platform.OS !== 'web') void SecureStore.setItemAsync(LOCATION_KEY, v).catch(() => undefined);
  },
};

function merge(brand: BrandSettings, branch: Branch | null): HotelSettings {
  return {
    name: brand.name,
    tagline: brand.tagline,
    description: brand.description,
    logoUrl: brand.logoUrl,
    heroImageUrl: brand.heroImageUrl ?? branch?.heroImageUrl ?? null,
    primaryColor: brand.primaryColor,
    accentColor: brand.accentColor,
    amenities: brand.amenities,
    payments: brand.payments,
    email: branch?.email ?? brand.email,
    currency: branch?.currency ?? 'NGN',
    phone: branch?.phone ?? null,
    address: branch?.address ?? null,
    location: branch?.location ?? null,
    checkInTime: branch?.checkInTime ?? '14:00',
    checkOutTime: branch?.checkOutTime ?? '11:00',
    cancellationPolicy: branch?.cancellationPolicy ?? '',
    roomServiceEnabled: branch?.roomServiceEnabled ?? false,
  };
}

const Ctx = createContext<SettingsValue | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { data, refetch } = useQuery({
    queryKey: ['settings'],
    staleTime: 5 * 60_000,
    queryFn: () => api<{ settings: BrandSettings }>('/api/settings').then((r) => r.settings),
  });
  const [slug, setSlug] = useState<string | null>(null);
  useEffect(() => {
    void store.get().then((v) => v && setSlug((cur) => cur ?? v));
  }, []);

  const branches = useMemo(() => data?.branches ?? [], [data]);
  const branch = branches.find((b) => b.slug === slug) ?? branches[0] ?? null;
  const settings = useMemo(() => (data ? merge(data, branch) : null), [data, branch]);
  const setBranch = useCallback((next: string) => {
    setSlug(next);
    store.set(next);
  }, []);

  if (settings) setCurrency(settings.currency);

  const brand = useMemo<Brand>(() => {
    const primary = data?.primaryColor ?? DEFAULT_BRAND.primary;
    const accent = data?.accentColor ?? DEFAULT_BRAND.accent;
    return { primary, onPrimary: onColor(primary), accent, onAccent: onColor(accent) };
  }, [data?.primaryColor, data?.accentColor]);

  return (
    <Ctx.Provider
      value={{ settings, brand, branches, branch, setBranch, multiLocation: branches.length > 1, refetch: () => void refetch() }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}

export const useBrand = () => useSettings().brand;
