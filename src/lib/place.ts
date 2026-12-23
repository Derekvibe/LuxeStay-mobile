import type { Branch } from './types';

/**
 * Where a branch is, in a few words for the location chips: "Lekki" or
 * "Lagos". Leaves out what's already in the branch's name.
 */
export function shortPlace(b: Pick<Branch, 'name' | 'city' | 'state'>) {
  const same = (a?: string | null) => !!a && b.name.toLowerCase().includes(a.toLowerCase());
  const city = b.city && !same(b.city) ? b.city : null;
  return city ?? (b.state && !same(b.state) ? b.state : '');
}
