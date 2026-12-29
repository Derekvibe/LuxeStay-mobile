import { useEffect, useRef, useState } from 'react';
import { router, Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, Vibration, View } from 'react-native';
import { api, ApiRequestError, formatMoney, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useBrand, useSettings } from '@/lib/settings';
import { colors } from '@/lib/theme';
import { formatDay } from '@/lib/dates';
import type { BoardUnit, Booking, Duty, Order, OrderStatus, Reservation, StaffMe } from '@/lib/types';
import { DUTY_LABELS } from '@/lib/types';
import { Button, Card, confirmAction, notify, StatusPill } from '@/components/ui';
import { NotificationBell, NotificationSettings } from '@/components/NotificationBell';

/**
 * Staff mode. Staff only ever see this screen: their shift, and the parts of
 * the job their duties include. Everything goes through /api/staff, which
 * checks the same rules on the server.
 */

type Tab = 'orders' | 'lounge' | 'desk' | 'rooms' | 'me';
const TABS: { key: Tab; label: string; duties: Duty[] }[] = [
  { key: 'orders', label: 'Orders', duties: ['ROOM_SERVICE', 'KITCHEN', 'RECEPTION'] },
  { key: 'lounge', label: 'Lounge', duties: ['HOST', 'RECEPTION', 'ROOM_SERVICE'] },
  { key: 'desk', label: 'Front desk', duties: ['RECEPTION'] },
  { key: 'rooms', label: 'Rooms', duties: ['RECEPTION', 'HOUSEKEEPING'] },
  { key: 'me', label: 'Me', duties: [] },
];
const CLAIMABLE: OrderStatus[] = ['RECEIVED', 'PREPARING', 'READY'];
const hours = (m: number) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`);
/** Where an order goes: a hotel room or a lounge table. */
const place = (o: Order) =>
  o.destination === 'TABLE' && o.table
    ? `${o.table.label ? `Table ${o.table.label}` : 'Table'} · ${o.table.spaceName}`
    : `Room ${o.roomNumber ?? '—'}`;
/** Which tab a notification opens (its link is a staff dashboard path). */
const tabForLink = (link: string | null): Tab | null => {
  const m = /^\/staff\/(orders|lounge|desk|rooms)\b/.exec(link ?? '');
  return (m?.[1] as Tab | undefined) ?? null;
};
const errorText = (e: unknown) => (e instanceof ApiRequestError ? e.message : 'Check your connection and try again.');

function useStaffAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ path, body, method = 'POST' }: { path: string; body?: unknown; method?: 'POST' | 'PATCH' }) =>
      api(`/api/staff${path}`, { method, body: JSON.stringify(body ?? {}) }),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['staff'] }),
    onError: (e) => notify('Couldn’t do that', errorText(e)),
  });
}

/* ---------------- Orders ---------------- */

function OrdersTab({ me, onShift }: { me: StaffMe; onShift: boolean }) {
  const brand = useBrand();
  const duties = me.user.duties ?? [];
  const waiter = duties.includes('ROOM_SERVICE');
  const kitchen = duties.includes('KITCHEN');
  const reception = duties.includes('RECEPTION');
  const act = useStaffAction();
  const [banner, setBanner] = useState<string | null>(null);
  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['staff', 'orders'],
    queryFn: () => api<{ orders: Order[] }>('/api/staff/orders?view=active').then((r) => r.orders),
    refetchInterval: 10_000,
  });

  // Buzz when an order arrives that wasn't there on the last check.
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!data) return;
    if (seen.current && onShift) {
      const fresh = data.filter((o) => !seen.current!.has(o.id) && o.status === 'RECEIVED');
      if (fresh.length) {
        Vibration.vibrate([0, 300, 150, 300]);
        setBanner(fresh.length === 1 ? `New order · ${place(fresh[0])}` : `${fresh.length} new orders`);
      }
    }
    seen.current = new Set(data.map((o) => o.id));
  }, [data, onShift]);
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 6000);
    return () => clearTimeout(t);
  }, [banner]);

  const status = (o: Order, to: OrderStatus, reason?: string) => act.mutate({ path: `/orders/${o.id}/status`, method: 'PATCH', body: { status: to, reason } });

  const actions = (o: Order) => {
    const out: { label: string; onPress: () => void; variant?: 'primary' | 'outline' | 'danger' }[] = [];
    if (kitchen && o.status === 'RECEIVED') out.push({ label: 'Start preparing', onPress: () => status(o, 'PREPARING') });
    if (kitchen && o.status === 'PREPARING') out.push({ label: 'Ready for pickup', onPress: () => status(o, 'READY') });
    if (waiter) {
      if (!o.claimedBy && CLAIMABLE.includes(o.status)) out.push({ label: 'I’ll take it', onPress: () => act.mutate({ path: `/orders/${o.id}/claim` }) });
      if (o.status === 'READY' && (o.mine || !o.claimedBy)) out.push({ label: 'Picked up', onPress: () => status(o, 'ON_THE_WAY') });
      if (o.mine && o.status === 'ON_THE_WAY') out.push({ label: 'Delivered', onPress: () => status(o, 'DELIVERED') });
      if (o.mine && CLAIMABLE.includes(o.status)) out.push({ label: 'Hand back', variant: 'outline', onPress: () => act.mutate({ path: `/orders/${o.id}/release` }) });
    }
    const canCancel = (reception && CLAIMABLE.includes(o.status)) || (kitchen && ['RECEIVED', 'PREPARING'].includes(o.status));
    if (canCancel)
      out.push({
        label: 'Cancel',
        variant: 'danger',
        onPress: () => confirmAction(`Cancel order for ${place(o)}?`, 'The guest is told the kitchen couldn’t make it. This can’t be undone.', 'Cancel order', () => status(o, 'CANCELLED', 'Sorry, the kitchen could not prepare this order')),
      });
    return out;
  };

  if (isLoading) return <ActivityIndicator style={{ marginTop: 40 }} color={brand.primary} />;
  const sorted = [...(data ?? [])].sort((a, b) => Number(!!b.mine) - Number(!!a.mine) || Number(!!b.alert) - Number(!!a.alert));

  return (
    <FlatList
      data={sorted}
      keyExtractor={(o) => o.id}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
      ListHeaderComponent={
        banner ? (
          <View style={[s.banner, { backgroundColor: brand.primary }]} accessibilityLiveRegion="assertive">
            <Text style={{ color: brand.onPrimary, fontWeight: '700' }}>🔔 {banner}</Text>
          </View>
        ) : undefined
      }
      ListEmptyComponent={<Text style={s.muted}>No open orders. New ones appear here automatically.</Text>}
      renderItem={({ item: o }) => (
        <Card style={[s.ticket, o.alert ? { borderColor: '#D97706', borderWidth: 2 } : null, o.mine ? { borderColor: brand.primary, borderWidth: 2 } : null]}>
          <View style={s.rowBetween}>
            <Text style={s.room}>{place(o)}</Text>
            <StatusPill status={o.status} />
          </View>
          <Text style={s.small}>{o.guest?.name} · waiting {o.waitingMinutes ?? 0} min</Text>
          {o.items.map((i) => (
            <Text key={i.id} style={s.item}><Text style={{ fontWeight: '700' }}>{i.quantity}×</Text> {i.name}</Text>
          ))}
          {o.notes ? <Text style={s.note}>“{o.notes}”</Text> : null}
          <Text style={[s.small, o.alert && !o.claimedBy ? { color: '#B45309', fontWeight: '700' } : null]}>
            {o.claimedBy ? (o.mine ? 'You are taking this' : `Taken by ${o.claimedBy.name}`) : o.alert ? 'Nobody has taken this yet' : 'Not taken yet'}
          </Text>
          <View style={s.actions}>
            {actions(o).map((a) => (
              <Button key={a.label} title={a.label} variant={a.variant} disabled={!onShift} loading={act.isPending && act.variables?.path.includes(o.id)} onPress={a.onPress} style={s.actionBtn} />
            ))}
          </View>
        </Card>
      )}
    />
  );
}

/* ---------------- Lounge ---------------- */

const LOUNGE_VIEWS = [
  { key: 'today', label: 'Today' },
  { key: 'seated', label: 'Seated now' },
] as const;

function ReservationTicket({ r, host, onShift, now }: { r: Reservation; host: boolean; onShift: boolean; now: number }) {
  const act = useStaffAction();
  const [table, setTable] = useState(r.tableLabel ?? '');
  const busy = act.isPending && act.variables?.path.includes(r.id);
  const balance = r.bill?.balance ?? 0;
  const money = (n: number) => formatMoney(n, r.currency);
  const status = (to: string, extra: Record<string, unknown> = {}) =>
    act.mutate({ path: `/reservations/${r.id}/status`, method: 'PATCH', body: { status: to, ...extra } });
  const started = new Date(r.startsAt).getTime() <= now;
  const activeOrders = (r.orders ?? []).filter((o) => !['DELIVERED', 'CANCELLED'].includes(o.status)).length;

  const seat = () => {
    if (r.kind === 'TABLES' && !table.trim()) return notify('Which table?', 'Type the table number first.');
    status('SEATED', r.kind === 'TABLES' ? { tableLabel: table.trim() } : {});
  };
  const takePayment = (method: 'CASH' | 'CARD' | 'TRANSFER') =>
    confirmAction(`Take ${money(balance)} by ${method.toLowerCase()}?`, `${r.guestName} · ${r.reference}`, 'Record payment', () =>
      act.mutate({ path: `/reservations/${r.id}/payments`, body: { amount: balance, method } }),
    );

  return (
    <Card style={s.ticket}>
      <View style={s.rowBetween}>
        <Text style={s.room}>{r.tableLabel ? `Table ${r.tableLabel} · ` : ''}{r.guestName}</Text>
        <StatusPill status={r.status} />
      </View>
      <Text style={s.small}>
        {r.time}{r.endTime ? ` – ${r.endTime}` : ''} · {r.partySize} guest{r.partySize > 1 ? 's' : ''} · {r.space?.name ?? 'Lounge'} · {r.reference}
      </Text>
      {r.occasion ? <Text style={s.item}>{r.occasion}</Text> : null}
      {r.notes ? <Text style={s.note}>“{r.notes}”</Text> : null}
      {host && r.guestPhone ? <Text style={s.small}>Phone: {r.guestPhone}</Text> : null}
      {host && r.status === 'SEATED' && (
        <Text style={[s.small, balance > 0 ? { color: '#B45309', fontWeight: '700' } : null]}>
          {balance > 0 ? `Bill to settle: ${money(balance)}` : 'Bill settled'}{activeOrders ? ` · ${activeOrders} order${activeOrders > 1 ? 's' : ''} still with the kitchen` : ''}
        </Text>
      )}
      {r.status === 'REQUESTED' && <Text style={s.small}>Private hire request: a manager approves it on the dashboard.</Text>}
      {host && (
        <View style={s.actions}>
          {r.status === 'CONFIRMED' && (
            <>
              {r.kind === 'TABLES' && (
                <TextInput
                  style={s.tableInput}
                  value={table}
                  onChangeText={setTable}
                  placeholder="Table no."
                  placeholderTextColor={colors.muted}
                  maxLength={30}
                  accessibilityLabel="Table number"
                />
              )}
              <Button title="Seat" disabled={!onShift} loading={busy} onPress={seat} style={s.actionBtn} />
              {started && (
                <Button
                  title="No-show"
                  variant="outline"
                  disabled={!onShift}
                  onPress={() => confirmAction(`Mark ${r.guestName} as a no-show?`, 'Their table is freed for others.', 'No-show', () => status('NO_SHOW'))}
                  style={s.actionBtn}
                />
              )}
            </>
          )}
          {r.status === 'SEATED' && balance > 0 &&
            (['CASH', 'CARD', 'TRANSFER'] as const).map((m) => (
              <Button key={m} title={m === 'CASH' ? 'Paid cash' : m === 'CARD' ? 'Paid card' : 'Paid transfer'} variant="outline" disabled={!onShift} onPress={() => takePayment(m)} style={s.actionBtn} />
            ))}
          {r.status === 'SEATED' && (
            <Button
              title="Close bill"
              disabled={!onShift || balance > 0 || activeOrders > 0}
              loading={busy}
              onPress={() => confirmAction(`Close ${r.guestName}’s bill?`, 'The party has left and the table is free again.', 'Close bill', () => status('COMPLETED'))}
              style={s.actionBtn}
            />
          )}
        </View>
      )}
    </Card>
  );
}

function LoungeTab({ me, onShift }: { me: StaffMe; onShift: boolean }) {
  const brand = useBrand();
  const duties = me.user.duties ?? [];
  const host = duties.includes('HOST') || duties.includes('RECEPTION');
  const [view, setView] = useState<(typeof LOUNGE_VIEWS)[number]['key']>(host ? 'today' : 'seated');
  const { data, isLoading, refetch, isRefetching, dataUpdatedAt } = useQuery({
    queryKey: ['staff', 'lounge', view],
    queryFn: () => api<{ reservations: Reservation[] }>(`/api/staff/reservations?view=${view}&pageSize=100`).then((r) => r.reservations),
    refetchInterval: 20_000,
  });
  const list = view === 'today' ? (data ?? []).filter((r) => !['CANCELLED', 'DECLINED'].includes(r.status)) : data ?? [];

  return (
    <FlatList
      data={list}
      keyExtractor={(r) => r.id}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
      ListHeaderComponent={
        host ? (
          <View style={s.segment}>
            {LOUNGE_VIEWS.map((v) => (
              <Pressable key={v.key} onPress={() => setView(v.key)} style={[s.segBtn, view === v.key && { backgroundColor: colors.card }]} accessibilityRole="tab" accessibilityState={{ selected: view === v.key }}>
                <Text style={[s.segText, view === v.key && { color: colors.text }]}>{v.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <Text style={s.small}>Parties seated in the lounge. Their food orders appear in Orders.</Text>
        )
      }
      ListEmptyComponent={
        isLoading ? <ActivityIndicator color={brand.primary} /> : <Text style={s.muted}>{view === 'seated' ? 'Nobody is seated right now.' : 'No reservations today.'}</Text>
      }
      renderItem={({ item }) => <ReservationTicket r={item} host={host} onShift={onShift} now={dataUpdatedAt} />}
    />
  );
}

/* ---------------- Front desk ---------------- */

const VIEWS = [
  { key: 'arrivals', label: 'Arrivals' },
  { key: 'in_house', label: 'In house' },
  { key: 'departures', label: 'Departures' },
] as const;

function DeskTab({ onShift }: { onShift: boolean }) {
  const brand = useBrand();
  const [view, setView] = useState<(typeof VIEWS)[number]['key']>('arrivals');
  const act = useStaffAction();
  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['staff', 'desk', view],
    queryFn: () => api<{ bookings: Booking[] }>(`/api/staff/bookings?view=${view}&pageSize=50`).then((r) => r.bookings),
    refetchInterval: 30_000,
  });

  const checkIn = async (b: Booking) => {
    try {
      const detail = await api<{ assignableUnits: { id: string; number: string; housekeeping: 'CLEAN' | 'DIRTY' }[] }>(`/api/staff/bookings/${b.id}`);
      const unit = detail.assignableUnits.find((u) => u.housekeeping === 'CLEAN') ?? detail.assignableUnits[0];
      if (!unit) return notify('No free room', `There’s no free ${b.room?.name ?? 'room'} right now.`);
      confirmAction(
        `Check in ${b.guest?.name ?? 'guest'}?`,
        `Room ${unit.number}${unit.housekeeping === 'DIRTY' ? ' (not marked clean yet)' : ''}. To pick a different room, use the web dashboard.`,
        'Check in',
        () => act.mutate({ path: `/bookings/${b.id}/status`, method: 'PATCH', body: { status: 'CHECKED_IN', roomUnitId: unit.id } }),
      );
    } catch (e) {
      notify('Couldn’t load the booking', errorText(e));
    }
  };

  return (
    <FlatList
      data={data ?? []}
      keyExtractor={(b) => b.id}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
      ListHeaderComponent={
        <View style={s.segment}>
          {VIEWS.map((v) => (
            <Pressable key={v.key} onPress={() => setView(v.key)} style={[s.segBtn, view === v.key && { backgroundColor: colors.card }]} accessibilityRole="tab" accessibilityState={{ selected: view === v.key }}>
              <Text style={[s.segText, view === v.key && { color: colors.text }]}>{v.label}</Text>
            </Pressable>
          ))}
        </View>
      }
      ListEmptyComponent={isLoading ? <ActivityIndicator color={brand.primary} /> : <Text style={s.muted}>Nobody in this list today.</Text>}
      renderItem={({ item: b }) => (
        <Card style={s.ticket}>
          <View style={s.rowBetween}>
            <Text style={s.room}>{b.guest?.name ?? 'Guest'}</Text>
            <StatusPill status={b.status} />
          </View>
          <Text style={s.small}>
            {b.room?.name}{b.roomNumber ? ` · Room ${b.roomNumber}` : ''} · {formatDay(b.checkIn)} → {formatDay(b.checkOut)} · {b.reference}
          </Text>
          {b.folio && b.folio.balance > 0 ? <Text style={[s.small, { color: '#B45309', fontWeight: '700' }]}>Balance due: take payment at the desk</Text> : null}
          <View style={s.actions}>
            {b.status === 'CONFIRMED' && <Button title="Check in" disabled={!onShift} onPress={() => void checkIn(b)} style={s.actionBtn} />}
            {b.status === 'CHECKED_IN' && (
              <Button
                title="Check out"
                disabled={!onShift}
                onPress={() => confirmAction(`Check out ${b.guest?.name ?? 'guest'}?`, 'The room will be marked for cleaning.', 'Check out', () => act.mutate({ path: `/bookings/${b.id}/status`, method: 'PATCH', body: { status: 'CHECKED_OUT' } }))}
                style={s.actionBtn}
              />
            )}
          </View>
        </Card>
      )}
    />
  );
}

/* ---------------- Rooms ---------------- */

function RoomsTab({ onShift, housekeeping }: { onShift: boolean; housekeeping: boolean }) {
  const brand = useBrand();
  const act = useStaffAction();
  const [dirtyOnly, setDirtyOnly] = useState(housekeeping);
  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['staff', 'rooms'],
    queryFn: () => api<{ units: BoardUnit[] }>('/api/staff/rooms').then((r) => r.units),
    refetchInterval: 30_000,
  });
  const units = (data ?? []).filter((u) => !dirtyOnly || u.housekeeping === 'DIRTY');

  return (
    <FlatList
      data={units}
      keyExtractor={(u) => u.id}
      numColumns={2}
      columnWrapperStyle={{ gap: 12 }}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
      ListHeaderComponent={
        <View style={s.segment}>
          {[true, false].map((v) => (
            <Pressable key={String(v)} onPress={() => setDirtyOnly(v)} style={[s.segBtn, dirtyOnly === v && { backgroundColor: colors.card }]} accessibilityRole="tab" accessibilityState={{ selected: dirtyOnly === v }}>
              <Text style={[s.segText, dirtyOnly === v && { color: colors.text }]}>{v ? 'Needs cleaning' : 'All rooms'}</Text>
            </Pressable>
          ))}
        </View>
      }
      ListEmptyComponent={isLoading ? <ActivityIndicator color={brand.primary} /> : <Text style={s.muted}>{dirtyOnly ? 'All rooms are clean.' : 'No rooms yet.'}</Text>}
      renderItem={({ item: u }) => (
        <Card style={[s.unit, u.occupancy === 'OCCUPIED' ? { borderColor: '#93C5FD' } : null]}>
          <Text style={s.unitNo}>{u.number}</Text>
          <Text style={s.small} numberOfLines={1}>{u.roomName}</Text>
          <StatusPill status={u.occupancy} />
          {u.departingToday ? <Text style={[s.small, { color: '#B45309' }]}>Checking out today</Text> : null}
          <StatusPill status={u.housekeeping} />
          <Button
            title={u.housekeeping === 'DIRTY' ? 'Mark clean' : 'Mark dirty'}
            variant={u.housekeeping === 'DIRTY' ? 'primary' : 'outline'}
            disabled={!onShift}
            onPress={() => act.mutate({ path: `/rooms/${u.id}`, method: 'PATCH', body: { housekeeping: u.housekeeping === 'DIRTY' ? 'CLEAN' : 'DIRTY' } })}
            style={{ minHeight: 40, marginTop: 4 }}
          />
        </Card>
      )}
    />
  );
}

/* ---------------- Me ---------------- */

function MeTab({ me }: { me: StaffMe }) {
  const { logout } = useAuth();
  const t = me.today;
  const duties = me.user.duties ?? [];
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Card style={s.ticket}>
        <Text style={s.room}>{me.user.name}</Text>
        <Text style={s.small}>{me.user.jobTitle ?? duties.map((d) => DUTY_LABELS[d]).join(', ')} · {me.branch.name}</Text>
      </Card>
      <Text style={s.h2}>Today</Text>
      <Card style={s.ticket}>
        <Text style={s.item}>On shift: {hours(t?.minutesWorked ?? 0)}</Text>
        {duties.includes('ROOM_SERVICE') && <Text style={s.item}>Orders delivered: {t?.ordersDelivered ?? 0}{t?.avgDeliveryMinutes != null ? ` (avg ${t.avgDeliveryMinutes} min)` : ''}</Text>}
        {duties.includes('KITCHEN') && <Text style={s.item}>Orders cooked: {t?.ordersPrepared ?? 0}</Text>}
        {(duties.includes('HOST') || duties.includes('RECEPTION')) && <Text style={s.item}>Lounge parties seated: {t?.partiesSeated ?? 0}</Text>}
        {duties.includes('RECEPTION') && <Text style={s.item}>Check-ins / outs: {t?.checkIns ?? 0} / {t?.checkOuts ?? 0} · payments {t?.paymentsTaken ?? 0}</Text>}
        {duties.includes('HOUSEKEEPING') && <Text style={s.item}>Rooms cleaned: {t?.roomsCleaned ?? 0}</Text>}
      </Card>
      <NotificationSettings email={me.user.email} />
      <Text style={s.muted}>Your full history is on the staff dashboard in a web browser.</Text>
      <Button title="Change password" variant="outline" onPress={() => router.push('/change-password')} />
      <Button title="Sign out" variant="outline" onPress={() => void logout().then(() => router.replace('/'))} />
    </ScrollView>
  );
}

/* ---------------- Screen ---------------- */

export default function StaffScreen() {
  const { user } = useAuth();
  const { settings } = useSettings();
  const brand = useBrand();
  const qc = useQueryClient();
  const isStaff = user?.role === 'STAFF' && !user.mustChangePassword;
  const { data: me, isLoading } = useQuery({
    queryKey: ['staff', 'me'],
    enabled: isStaff,
    refetchInterval: 60_000,
    queryFn: () => api<StaffMe>('/api/staff/me'),
  });
  const shift = useMutation({
    mutationFn: (action: 'start' | 'end') => api(`/api/staff/shift/${action}`, post()),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['staff'] }),
    onError: (e) => notify('Couldn’t update your shift', errorText(e)),
  });
  const duties = me?.user.duties ?? [];
  const tabs = TABS.filter((t) => !t.duties.length || t.duties.some((d) => duties.includes(d)));
  const [tab, setTab] = useState<Tab | null>(null);
  const current = tab ?? tabs[0]?.key ?? 'me';

  useEffect(() => {
    if (!user) router.replace('/');
  }, [user]);

  if (!isStaff || isLoading || !me) {
    return <View style={s.center}><ActivityIndicator size="large" color={brand.primary} /></View>;
  }
  const onShift = !!me.shift;

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: `${settings?.name ?? 'Hotel'} · ${me.branch.name}`,
          headerBackVisible: false,
          gestureEnabled: false,
          headerRight: () => (
            <NotificationBell
              onShift={onShift}
              ordersBuzzHere={current === 'orders'}
              onOpen={(n) => {
                const to = tabForLink(n.link);
                if (to && tabs.some((t) => t.key === to)) setTab(to);
              }}
            />
          ),
        }}
      />
      <View style={s.shiftBar}>
        <Text style={s.shiftText}>{onShift ? `On shift · ${hours(me.shift!.minutes)}` : 'Off shift'}</Text>
        <Button
          title={onShift ? 'End shift' : 'Start shift'}
          variant={onShift ? 'outline' : 'primary'}
          loading={shift.isPending}
          onPress={() => (onShift ? confirmAction('End your shift?', 'Orders you haven’t picked up go back to the team.', 'End shift', () => shift.mutate('end')) : shift.mutate('start'))}
          style={{ minHeight: 40, paddingHorizontal: 16 }}
        />
      </View>
      {!onShift && <Text style={s.offShift}>Start your shift to take orders, seat guests and update rooms.</Text>}
      <View style={[s.segment, { marginHorizontal: 16, marginTop: 12 }]} accessibilityRole="tablist">
        {tabs.map((t) => (
          <Pressable key={t.key} onPress={() => setTab(t.key)} style={[s.segBtn, current === t.key && { backgroundColor: colors.card }]} accessibilityRole="tab" accessibilityState={{ selected: current === t.key }}>
            <Text style={[s.segText, current === t.key && { color: colors.text }]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flex: 1 }}>
        {current === 'orders' && <OrdersTab me={me} onShift={onShift} />}
        {current === 'lounge' && <LoungeTab me={me} onShift={onShift} />}
        {current === 'desk' && <DeskTab onShift={onShift} />}
        {current === 'rooms' && <RoomsTab onShift={onShift} housekeeping={duties.includes('HOUSEKEEPING')} />}
        {current === 'me' && <MeTab me={me} />}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  shiftBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 12, gap: 12 },
  shiftText: { fontSize: 16, fontWeight: '700', color: colors.text },
  offShift: { marginHorizontal: 16, marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: colors.warnBg, color: colors.warnFg, fontSize: 13 },
  segment: { flexDirection: 'row', backgroundColor: colors.border, borderRadius: 12, padding: 4, marginBottom: 4 },
  segBtn: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  segText: { fontWeight: '600', color: colors.muted, fontSize: 13 },
  banner: { borderRadius: 12, padding: 12, marginBottom: 4 },
  ticket: { gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  room: { fontSize: 18, fontWeight: '800', color: colors.text },
  item: { fontSize: 15, color: colors.text },
  note: { fontSize: 14, color: colors.warnFg, backgroundColor: colors.warnBg, padding: 8, borderRadius: 8 },
  small: { fontSize: 12, color: colors.muted },
  muted: { fontSize: 14, color: colors.muted, textAlign: 'center', marginTop: 24 },
  h2: { fontSize: 18, fontWeight: '800', color: colors.text, marginTop: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  actionBtn: { minHeight: 40, paddingHorizontal: 14, flexGrow: 1 },
  unit: { flex: 1, gap: 4, alignItems: 'flex-start' },
  unitNo: { fontSize: 22, fontWeight: '800', color: colors.text },
  tableInput: { minHeight: 40, minWidth: 90, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 10, fontSize: 15, color: colors.text, backgroundColor: colors.background },
});
