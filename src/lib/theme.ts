/** Neutral UI colours. Brand colours come from the hotel's settings (see useBrand). */
export const colors = {
  background: '#F6F7F9',
  card: '#FFFFFF',
  text: '#111827',
  muted: '#6B7280',
  border: '#E5E7EB',
  danger: '#B91C1C',
  success: '#15803D',
  warnBg: '#FEF3C7',
  warnFg: '#92400E',
};

export const DEFAULT_BRAND = { primary: '#1B2A4A', accent: '#E8B931' };

type Tone = { bg: string; fg: string };
const tones: Record<'neutral' | 'info' | 'good' | 'warn' | 'bad', Tone> = {
  neutral: { bg: '#F3F4F6', fg: '#4B5563' },
  info: { bg: '#DBEAFE', fg: '#1E40AF' },
  good: { bg: '#DCFCE7', fg: '#166534' },
  warn: { bg: '#FEF3C7', fg: '#92400E' },
  bad: { bg: '#FEE2E2', fg: '#991B1B' },
};

const STATUS: Record<string, [keyof typeof tones, string]> = {
  // bookings
  PENDING: ['warn', 'Awaiting payment'],
  CONFIRMED: ['info', 'Confirmed'],
  CHECKED_IN: ['good', 'Checked in'],
  CHECKED_OUT: ['neutral', 'Completed'],
  CANCELLED: ['bad', 'Cancelled'],
  // payment state
  UNPAID: ['warn', 'Unpaid'],
  PARTIAL: ['warn', 'Part paid'],
  PAID: ['good', 'Paid'],
  REFUND_DUE: ['info', 'Refund due'],
  REFUNDED: ['neutral', 'Refunded'],
  NONE: ['neutral', 'Nothing to pay'],
  // orders
  PENDING_PAYMENT: ['warn', 'Awaiting payment'],
  RECEIVED: ['info', 'Received'],
  PREPARING: ['info', 'Preparing'],
  READY: ['info', 'Ready'],
  // rooms
  CLEAN: ['good', 'Clean'],
  DIRTY: ['warn', 'Needs cleaning'],
  OCCUPIED: ['info', 'Occupied'],
  VACANT: ['neutral', 'Vacant'],
  OUT_OF_SERVICE: ['bad', 'Out of service'],
  ON_THE_WAY: ['info', 'On the way'],
  DELIVERED: ['good', 'Delivered'],
  // lounge reservations
  REQUESTED: ['warn', 'Waiting for the hotel'],
  SEATED: ['good', 'Seated'],
  COMPLETED: ['neutral', 'Completed'],
  NO_SHOW: ['bad', 'Missed'],
  DECLINED: ['bad', 'Declined'],
};

export function statusStyle(status: string): Tone & { label: string } {
  const [tone, label] = STATUS[status] ?? ['neutral', status];
  return { ...tones[tone], label };
}

/** Near-white or near-black text, whichever contrasts better with `hex`. */
export function onColor(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#FFFFFF';
  const n = parseInt(m[1], 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  const vsWhite = 1.05 / (L + 0.05);
  const vsDark = (L + 0.05) / (0.0144 + 0.05);
  return vsWhite >= vsDark ? '#FFFFFF' : '#111827';
}
