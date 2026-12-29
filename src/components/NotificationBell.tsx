import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, RefreshControl, StyleSheet, Switch, Text, Vibration, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiRequestError, post } from '@/lib/api';
import { useBrand } from '@/lib/settings';
import { colors } from '@/lib/theme';
import type { AppNotification, NotificationCategory, NotificationPrefs } from '@/lib/types';
import { Card, notify } from '@/components/ui';

const ICONS: Record<NotificationCategory, keyof typeof Ionicons.glyphMap> = {
  bookings: 'bed-outline',
  orders: 'restaurant-outline',
  reservations: 'wine-outline',
  alerts: 'warning-outline',
};

const countKey = ['notifications', 'count'] as const;
const listKey = ['notifications', 'list'] as const;
const prefsKey = ['notifications', 'preferences'] as const;

function ago(iso: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 24 * 60) return `${Math.floor(mins / 60)}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/**
 * The bell for staff mode (same notifications as the staff dashboard's bell).
 * Sits in the header, shows the unread count, checks every 30 seconds while
 * the app is open, and buzzes when something new arrives during a shift
 * (on the Orders tab: for everything except new orders, which that tab
 * already buzzes for).
 * Tapping a notification marks it read and opens the right tab.
 */
type Counts = { unread: number; byCategory?: Record<NotificationCategory, number> };

export function NotificationBell({
  onShift,
  ordersBuzzHere,
  onOpen,
}: {
  onShift: boolean;
  /** The screen already buzzes for new orders: only buzz for bookings, reservations and alerts. */
  ordersBuzzHere?: boolean;
  onOpen: (n: AppNotification) => void;
}) {
  const brand = useBrand();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data: count } = useQuery({
    queryKey: countKey,
    queryFn: () => api<Counts>('/api/notifications/unread-count'),
    refetchInterval: 30_000,
  });
  const list = useQuery({
    queryKey: listKey,
    queryFn: () => api<{ notifications: AppNotification[]; unread: number }>('/api/notifications?limit=30'),
    enabled: open,
  });

  const unread = count?.unread ?? 0;

  // Buzz when something new arrives (not on the first check). Counted
  // without orders too, for screens that already buzz for new orders.
  const last = useRef<{ all: number; notOrders: number } | null>(null);
  useEffect(() => {
    if (count == null) return;
    const now = { all: count.unread, notOrders: count.unread - (count.byCategory?.orders ?? 0) };
    const before = last.current;
    if (before && onShift) {
      const fresh = ordersBuzzHere ? now.notOrders > before.notOrders : now.all > before.all;
      if (fresh) Vibration.vibrate([0, 200, 100, 200]);
    }
    last.current = now;
  }, [count, onShift, ordersBuzzHere]);

  // After marking read: fetch the new counts, and start comparing from them.
  const refresh = () => {
    last.current = null;
    void qc.invalidateQueries({ queryKey: countKey });
    void qc.invalidateQueries({ queryKey: listKey });
  };
  const markRead = useMutation({
    mutationFn: (id: string) => api<{ unread: number }>(`/api/notifications/${id}/read`, post()),
    onSuccess: refresh,
  });
  const markAll = useMutation({
    mutationFn: () => api<{ unread: number }>('/api/notifications/read-all', post()),
    onSuccess: refresh,
    onError: () => notify('Couldn’t mark them read', 'Check your connection and try again.'),
  });

  const items = list.data?.notifications ?? [];

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        hitSlop={10}
        style={s.bellBtn}
        accessibilityRole="button"
        accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      >
        <Ionicons name={unread ? 'notifications' : 'notifications-outline'} size={24} color={brand.onPrimary} />
        {unread > 0 && (
          <View style={s.badge}>
            <Text style={s.badgeText}>{unread > 99 ? '99+' : unread}</Text>
          </View>
        )}
      </Pressable>

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom']}>
          <View style={s.sheetHeader}>
            <Text style={s.sheetTitle}>Notifications</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
              <Pressable
                onPress={() => markAll.mutate()}
                disabled={!unread || markAll.isPending}
                hitSlop={8}
                accessibilityRole="button"
                style={{ opacity: !unread ? 0.4 : 1 }}
              >
                <Text style={[s.link, { color: brand.primary }]}>Mark all read</Text>
              </Pressable>
              <Pressable onPress={() => setOpen(false)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close">
                <Ionicons name="close" size={26} color={colors.text} />
              </Pressable>
            </View>
          </View>
          {list.isLoading ? (
            <ActivityIndicator style={{ marginTop: 40 }} color={brand.primary} />
          ) : (
            <FlatList
              data={items}
              keyExtractor={(n) => n.id}
              contentContainerStyle={{ padding: 16, gap: 10 }}
              refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} />}
              ListEmptyComponent={<Text style={s.muted}>You’re all caught up.</Text>}
              renderItem={({ item: n }) => (
                <Pressable
                  onPress={() => {
                    if (!n.read) markRead.mutate(n.id);
                    setOpen(false);
                    onOpen(n);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${n.read ? '' : 'Unread. '}${n.title}. ${n.body}`}
                >
                  <Card style={[s.item, !n.read && { borderColor: brand.primary }]}>
                    <Ionicons
                      name={ICONS[n.category] ?? 'notifications-outline'}
                      size={20}
                      color={n.category === 'alerts' ? '#B45309' : colors.muted}
                      style={{ marginTop: 2 }}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[s.itemTitle, !n.read && { fontWeight: '800' }]}>{n.title}</Text>
                      <Text style={s.itemBody} numberOfLines={3}>{n.body}</Text>
                      <Text style={s.itemTime}>{ago(n.createdAt)}</Text>
                    </View>
                    {!n.read && <View style={[s.dot, { backgroundColor: brand.primary }]} />}
                  </Card>
                </Pressable>
              )}
            />
          )}
        </SafeAreaView>
      </Modal>
    </>
  );
}

type PrefsResponse = {
  preferences: NotificationPrefs;
  categories: { id: NotificationCategory; label: string; description: string }[];
};

/** Which notifications this person gets, in the app and by email (same settings as on the web). */
export function NotificationSettings({ email }: { email: string }) {
  const brand = useBrand();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: prefsKey, queryFn: () => api<PrefsResponse>('/api/notifications/preferences') });
  const save = useMutation({
    mutationFn: (change: Partial<Record<NotificationCategory, { email?: boolean; inApp?: boolean }>>) =>
      api<{ preferences: NotificationPrefs }>('/api/notifications/preferences', { method: 'PATCH', body: JSON.stringify(change) }),
    onMutate: async (change) => {
      await qc.cancelQueries({ queryKey: prefsKey });
      const before = qc.getQueryData<PrefsResponse>(prefsKey);
      if (before) {
        const next = { ...before.preferences };
        for (const [c, v] of Object.entries(change) as [NotificationCategory, { email?: boolean; inApp?: boolean }][]) {
          next[c] = { ...next[c], ...v };
        }
        qc.setQueryData<PrefsResponse>(prefsKey, { ...before, preferences: next });
      }
      return { before };
    },
    onError: (e, _c, ctx) => {
      if (ctx?.before) qc.setQueryData(prefsKey, ctx.before);
      notify('Couldn’t save', e instanceof ApiRequestError ? e.message : 'Check your connection and try again.');
    },
    onSuccess: (r) => qc.setQueryData<PrefsResponse>(prefsKey, (old) => (old ? { ...old, preferences: r.preferences } : old)),
  });

  return (
    <Card style={{ padding: 14, gap: 10 }}>
      <Text style={s.settingsTitle}>Notifications</Text>
      <Text style={s.itemBody}>What you’re told about while on shift, for your duties. Emails go to {email}.</Text>
      {isLoading || !data ? (
        <ActivityIndicator color={brand.primary} />
      ) : (
        <>
          <View style={s.prefRow}>
            <View style={{ flex: 1 }} />
            <Text style={s.prefHead}>App</Text>
            <Text style={s.prefHead}>Email</Text>
          </View>
          {data.categories.map((c) => {
            const p = data.preferences[c.id];
            return (
              <View key={c.id} style={s.prefRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.itemTitle}>{c.label}</Text>
                  <Text style={s.itemTime}>{c.description}</Text>
                </View>
                <View style={s.prefCell}>
                  <Switch
                    value={p.inApp}
                    onValueChange={(v) => save.mutate({ [c.id]: { inApp: v } })}
                    trackColor={{ true: brand.primary }}
                    accessibilityLabel={`${c.label} in the app`}
                  />
                </View>
                <View style={s.prefCell}>
                  <Switch
                    value={p.email}
                    onValueChange={(v) => save.mutate({ [c.id]: { email: v } })}
                    trackColor={{ true: brand.primary }}
                    accessibilityLabel={`${c.label} by email`}
                  />
                </View>
              </View>
            );
          })}
        </>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  bellBtn: { padding: 4, marginRight: 4 },
  badge: {
    position: 'absolute',
    top: -2,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.card,
  },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  link: { fontSize: 15, fontWeight: '700' },
  item: { flexDirection: 'row', gap: 12, padding: 14, alignItems: 'flex-start' },
  itemTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  itemBody: { fontSize: 13, color: colors.muted },
  itemTime: { fontSize: 12, color: colors.muted },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  muted: { fontSize: 14, color: colors.muted, textAlign: 'center', marginTop: 40 },
  settingsTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  prefRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  prefHead: { width: 56, textAlign: 'center', fontSize: 12, fontWeight: '700', color: colors.muted },
  prefCell: { width: 56, alignItems: 'center' },
});
