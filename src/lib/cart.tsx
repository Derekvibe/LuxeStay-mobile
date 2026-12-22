import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { MenuItem } from './types';

/** Room-service cart. The server re-prices every line, so only ids and quantities matter. */
export interface CartLine {
  item: Pick<MenuItem, 'id' | 'name' | 'price'>;
  quantity: number;
}

interface CartValue {
  lines: CartLine[];
  count: number;
  subtotal: number;
  add: (item: CartLine['item']) => void;
  setQuantity: (id: string, q: number) => void;
  clear: () => void;
}

const Ctx = createContext<CartValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const add = useCallback((item: CartLine['item']) => {
    setLines((prev) =>
      prev.some((l) => l.item.id === item.id)
        ? prev.map((l) => (l.item.id === item.id ? { ...l, quantity: Math.min(20, l.quantity + 1) } : l))
        : [...prev, { item, quantity: 1 }],
    );
  }, []);
  const setQuantity = useCallback((id: string, q: number) => {
    setLines((prev) => (q <= 0 ? prev.filter((l) => l.item.id !== id) : prev.map((l) => (l.item.id === id ? { ...l, quantity: Math.min(20, q) } : l))));
  }, []);
  const clear = useCallback(() => setLines([]), []);
  const value = useMemo(
    () => ({
      lines,
      count: lines.reduce((n, l) => n + l.quantity, 0),
      subtotal: lines.reduce((n, l) => n + l.quantity * l.item.price, 0),
      add,
      setQuantity,
      clear,
    }),
    [lines, add, setQuantity, clear],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
