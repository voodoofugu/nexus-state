import { it, expect, vi } from "vitest";
import { createNexus, select, withSelect } from "../experiments/computed/declarations";
import { state, totals } from "../experiments/computed/cart";

it("shares lazy declarations with actions and keeps snapshots raw", () => {
  const subtotal = vi.fn(totals.subtotal);
  const model = createNexus({
    state,
    computed: { ...totals, subtotal },
    acts(get, set, computed) {
      const { total } = computed;
      return {
        change() {
          set({ quantity: get("quantity") + 1 });
          const interim = total.get();
          set({ discount: 0.2 });
          return [interim, total.get()];
        },
      };
    },
  });
  const { total } = model.computed;
  expect(subtotal).not.toHaveBeenCalled();
  expect(total).toBe(model.computed.total);
  const fn = vi.fn();
  const off = total.subscribe(fn);
  expect(total.get()).toBe(180);
  expect(model.acts.change()).toEqual([270, 240]);
  expect(fn).toHaveBeenCalledExactlyOnceWith(240, expect.objectContaining({ source: "change" }));
  expect(subtotal).toHaveBeenCalledTimes(2);
  expect(Object.keys(model.get())).toEqual(Object.keys(state));
  expect(() => model.set({ total: 0 } as never)).toThrow(/Read-only/);
  expect(total.get()).toBe(240);
  off();
  model.reset();
  expect(fn).toHaveBeenCalledOnce();
  expect(total.get()).toBe(180);
});
it("isolates stores created from the same definitions and rejects collisions", () => {
  const a = createNexus({ state, computed: totals });
  const b = createNexus({ state, computed: totals });
  a.set({ quantity: 1 });
  expect([a.computed.total.get(), b.computed.total.get()]).toEqual([90, 180]);
  expect(() => createNexus({ state, computed: { price: () => 1 } } as never)).toThrow(/Conflicting/);
});
it("compares public selector shapes including independent stores with overlapping keys", () => {
  const cart = withSelect(createNexus({ state }));
  const rate = createNexus({ state: { price: 3, loading: false } });
  const values = [select(cart, (s) => s.price), select((s) => s.price, [cart]), cart.select((s) => s.price)];
  const calc = vi.fn(
    ([a, b]: readonly [Readonly<typeof state>, Readonly<{ price: number; loading: boolean }>]) =>
      a.price * b.price,
  );
  const converted = select(calc, [cart, rate]);
  const fn = vi.fn();
  const off = converted.subscribe(fn);
  rate.set({ loading: true });
  expect(calc).toHaveBeenCalledOnce();
  rate.set({ price: 2 });
  cart.set({ price: 50 });
  expect(values.map((v) => v.get())).toEqual([50, 50, 50]);
  expect(fn.mock.calls.map(([n]) => n)).toEqual([200, 100]);
  off();
  rate.set({ price: 4 });
  expect(calc).toHaveBeenCalledTimes(3);
  expect(converted.get()).toBe(200);
});
