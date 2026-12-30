import { it, expect, vi } from "vitest";
import { createActs } from "../src/index";
import { createNexus as core } from "../experiments/computed/computed-entry";
import { createNexus, createComputed } from "../experiments/computed/optional";
import { createModel } from "../experiments/computed/model";
import { state, totals } from "../experiments/computed/cart";

it("keeps the plain path and shares an opt-in definition across isolated instances", () => {
  expect("computed" in createNexus({ state })).toBe(false);
  const computed = createComputed(totals);
  const a = createNexus({
    state,
    computed,
    acts: (_, set, c) => ({
      buy() {
        set({ quantity: 3 });
        return c.total.get();
      },
    }),
  });
  const b = createNexus({ state, computed });
  expect(a.acts.buy()).toBe(270);
  expect(b.computed.total.get()).toBe(180);
});
it("keeps existing createActs slices and cross-action batching", () => {
  type Actions = { add(): void; twice(): void };
  const add = createActs<typeof state, Actions>((get, set) => ({
    add() {
      set({ quantity: get("quantity") + 1 });
    },
  }));
  const twice = createActs<typeof state, Actions>(() => ({
    twice() {
      this.add();
      this.add();
    },
  }));
  const cart = createNexus({ state, computed: createComputed(totals), acts: [add, twice] });
  const fn = vi.fn();
  const off = cart.computed.total.subscribe(fn);
  cart.acts.twice();
  expect(fn).toHaveBeenCalledExactlyOnceWith(360, expect.objectContaining({ source: "twice" }));
  off();
});
it("tracks multiple named stores including computed values, equal switches and disposal", () => {
  const cart = core({ state, computed: totals });
  const currency = createNexus({ state: { price: 1, discount: 0 } });
  const watch = vi.spyOn(currency, "subscribe");
  const calls = vi.fn();
  const checkout = createModel({
    state: { convert: false },
    dependencies: { cart, currency },
    computed: {
      rate() {
        return this.state.convert ? this.dependencies.currency.price : 1;
      },
      due() {
        calls();
        return this.dependencies.cart.total * this.computed.rate;
      },
    },
    acts: (_, set, c) => ({
      convert() {
        set({ convert: true });
        return c.due.get();
      },
    }),
  });
  const fn = vi.fn();
  const off = checkout.computed.due.subscribe(fn);
  expect(watch).not.toHaveBeenCalled();
  expect(checkout.acts.convert()).toBe(180);
  expect(watch).toHaveBeenCalledOnce();
  currency.set({ discount: 1 });
  expect(calls).toHaveBeenCalledOnce();
  currency.set({ price: 2 });
  cart.set({ price: 50 });
  checkout.set({ convert: false });
  currency.set({ price: 4 });
  expect(fn.mock.calls.map(([n]) => n)).toEqual([360, 180, 90]);
  off();
  cart.set({ price: 30 });
  expect(calls).toHaveBeenCalledTimes(4);
  expect(checkout.computed.due.get()).toBe(54);
});
