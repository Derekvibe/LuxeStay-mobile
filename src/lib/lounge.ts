import { formatMoney } from './api';
import type { LoungeSpace } from './types';

/** One line telling the guest what reserving costs. */
export function priceLine(s: LoungeSpace) {
  const p = formatMoney(s.price, s.currency);
  if (s.pricing === 'DEPOSIT') return `${p} deposit per person, taken off your bill`;
  if (s.pricing === 'HIRE_FEE') return `${p} to hire the space`;
  return 'Free to reserve';
}

/** The biggest party one reservation can be. */
export const largestParty = (s: LoungeSpace) => Math.min(s.maxPartySize, s.capacity);
