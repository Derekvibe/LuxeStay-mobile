import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { api, ApiRequestError, formatMoney, post } from '@/lib/api';
import { formatDay } from '@/lib/dates';
import type { Payment, Reservation } from '@/lib/types';
import { colors } from '@/lib/theme';
import { useBrand, useSettings } from '@/lib/settings';
import { Button, confirmAction, notify, startCheckout, StatusPill } from './ui';

const hasStarted = (iso: string) => new Date(iso).getTime() <= Date.now();
const payBy = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** A guest's lounge reservation, with its bill and what they can do next. */
export function ReservationCard({ r }: { r: Reservation }) {
  const qc = useQueryClient();
  const brand = useBrand();
  const { settings } = useSettings();
  const bill = r.bill;
  const money = (n: number) => formatMoney(n, r.currency);
  const closed = ['CANCELLED', 'DECLINED', 'NO_SHOW'].includes(r.status);
  const due = r.status === 'PENDING_PAYMENT' ? bill?.upfrontDue ?? 0 : ['CONFIRMED', 'SEATED'].includes(r.status) ? bill?.balance ?? 0 : 0;
  const canPay = !!settings?.payments.online && due > 0;
  const canCancel = ['REQUESTED', 'PENDING_PAYMENT', 'CONFIRMED'].includes(r.status) && !hasStarted(r.startsAt);
  const err = (title: string) => (e: unknown) => notify(title, e instanceof ApiRequestError ? e.message : 'Please try again.');

  const pay = useMutation({
    mutationFn: () => api<{ payment: Payment }>(`/api/reservations/${r.id}/pay`, post()).then((x) => x.payment),
    onSuccess: (p) => void startCheckout(p),
    onError: err('Could not start payment'),
  });
  const cancel = useMutation({
    mutationFn: () => api(`/api/reservations/${r.id}/cancel`, post()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-reservations'] }),
    onError: err('Could not cancel'),
  });

  return (
    <View style={s.card}>
      <View style={s.row}>
        <Text style={s.title}>{r.space?.name ?? 'Lounge'}</Text>
        <StatusPill status={r.status} />
      </View>
      <Text style={s.ref}>{r.reference}{r.tableLabel ? ` · Table ${r.tableLabel}` : ''}</Text>
      <Text style={s.muted}>
        {formatDay(r.date)} · {r.time} – {r.endTime} · {r.partySize} guest{r.partySize > 1 ? 's' : ''}{r.occasion ? ` · ${r.occasion}` : ''}
      </Text>
      {r.status === 'REQUESTED' && <Text style={s.info}>The hotel will look at your request. Nothing is charged until they confirm it.</Text>}
      {r.status === 'PENDING_PAYMENT' && (
        <Text style={s.warn}>Pay {money(due)}{r.holdExpiresAt ? ` by ${payBy(r.holdExpiresAt)}` : ''} to keep this reservation.</Text>
      )}
      {(r.status === 'CANCELLED' || r.status === 'DECLINED') && r.cancelReason ? <Text style={s.muted}>{r.cancelReason}</Text> : null}
      {closed && r.paymentState === 'REFUND_DUE' && <Text style={s.muted}>The hotel will refund what you paid under its cancellation policy.</Text>}

      {bill && !closed && bill.charges + bill.paid > 0 && (
        <View style={s.bill}>
          {bill.hireFee > 0 && <View style={s.row}><Text style={s.muted}>Hire fee</Text><Text style={s.value}>{money(bill.hireFee)}</Text></View>}
          {bill.dining > 0 && <View style={s.row}><Text style={s.muted}>Food & drink</Text><Text style={s.value}>{money(bill.dining)}</Text></View>}
          {bill.paid > 0 && <View style={s.row}><Text style={s.muted}>Paid{r.depositAmount > 0 ? ' (incl. deposit)' : ''}</Text><Text style={s.value}>−{money(bill.paid)}</Text></View>}
          <View style={[s.row, s.billTotal]}>
            <Text style={s.totalLabel}>{bill.credit > 0 ? 'In credit' : bill.balance > 0 ? 'Balance due' : 'Balance'}</Text>
            <Text style={[s.total, { color: brand.primary }]}>{money(bill.credit > 0 ? bill.credit : bill.balance)}</Text>
          </View>
        </View>
      )}

      {canPay && (
        <Button
          title={r.status === 'PENDING_PAYMENT' ? `Pay ${money(due)} to confirm` : `Pay bill · ${money(due)}`}
          onPress={() => pay.mutate()}
          loading={pay.isPending}
          style={{ minHeight: 44 }}
        />
      )}
      {r.status === 'SEATED' && <Button title="Order to my table" variant="accent" onPress={() => router.navigate('/dining')} style={{ minHeight: 44 }} />}
      {canCancel && (
        <Button
          title={r.status === 'REQUESTED' ? 'Withdraw request' : 'Cancel reservation'}
          variant="danger"
          loading={cancel.isPending}
          onPress={() =>
            confirmAction(
              'Cancel reservation?',
              `${r.reference} will be cancelled. This can’t be undone.${bill && bill.paid > 0 ? ' Any refund is handled by the hotel.' : ''}`,
              'Cancel reservation',
              () => cancel.mutate(),
            )
          }
          style={{ minHeight: 44 }}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '700', color: colors.text, flexShrink: 1 },
  ref: { fontSize: 12, color: colors.muted, fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) },
  muted: { fontSize: 14, color: colors.muted },
  value: { fontSize: 14, color: colors.text },
  info: { fontSize: 13, color: colors.text, backgroundColor: colors.background, padding: 10, borderRadius: 8 },
  warn: { fontSize: 13, color: colors.warnFg, backgroundColor: colors.warnBg, padding: 10, borderRadius: 8 },
  bill: { backgroundColor: colors.background, borderRadius: 10, padding: 12, gap: 6 },
  billTotal: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 6 },
  totalLabel: { fontSize: 15, fontWeight: '700', color: colors.text },
  total: { fontSize: 17, fontWeight: '800' },
});
