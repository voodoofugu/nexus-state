import type { Computed } from "./declarations";
export const state = { price: 100, quantity: 2, discount: 0.1 };
type Totals = { subtotal: number; discountAmount: number; total: number };

export const totals: Computed<typeof state, Totals> = {
  subtotal: (state) => state.price * state.quantity,
  discountAmount: (state, computed) => computed.subtotal * state.discount,
  total: (_, computed) => computed.subtotal - computed.discountAmount,
};
