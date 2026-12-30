import { expect, it, vi } from "vitest";
import { createNexus, createComputed, createActs, type Computed } from "../src";
import { createReactNexus } from "../src/react";

const state = { price: 100, qty: 2, discount: 0.1 };
type Amounts = { subtotal: number; total: number };
const definitions: Computed<typeof state, Amounts> = {
  subtotal: (s) => s.price * s.qty,
  total(s, c) {
    return c.subtotal * (1 - this.state.discount);
  },
};
it("supports mixed definitions, raw snapshots and one final action notification", () => {
  const cart = createNexus({
    state,
    computed: definitions,
    acts: (_, set, c) => ({
      add() {
        set({ qty: 3 });
        const before = c.total.get();
        set({ price: 200 });
        return before;
      },
    }),
  });
  const { total } = cart.computed;
  const fn = vi.fn();
  const stop = total.subscribe(fn);
  expect(total.get()).toBe(180);
  const amount: number = cart.acts.add();
  expect(amount).toBe(270);
  expect(fn).toHaveBeenCalledExactlyOnceWith(540, { source: "add" });
  stop();
  cart.reset();
  expect(cart.get()).toEqual(state);
  expect(total.get()).toBe(180);
  expect(() => cart.set({ total: 1 } as never)).toThrow(/Read-only/);
});
it("infers method chains and combines slices", () => {
  const amounts = createComputed(state, {
    subtotal() {
      return this.state.price * this.state.qty;
    },
    total() {
      return this.computed.subtotal * (1 - this.state.discount);
    },
  });
  const extra = createComputed<typeof state, { label: string }>({
    label: (s) => String(s.qty),
  });
  const actions = createActs<typeof state, { read(): number }, Amounts>((get, set, c) => ({
    read: () => c.total.get(),
  }));
  const cart = createNexus({ state, computed: [amounts, extra], acts: [actions] });
  const result: number = cart.computed.total.get();
  expect(result).toBe(180);
  expect(cart.acts.read()).toBe(180);
  expect(cart.computed.label.get()).toBe("2");
  expect(() => createNexus({ state, computed: [extra, extra] })).toThrow(/Conflicting/);
});
it("supports arrows with named dependencies across stores", () => {
  const currency = createNexus({ state: { rate: 2 } });
  const cart = createReactNexus({ state, computed: { amount: (s) => s.price * s.qty } });
  const order = createNexus({
    state: { active: true },
    deps: { cart, currency },
    computed: {
      due: (s, _, deps) => (s.active ? deps.cart.amount * deps.currency.rate : 0),
    },
  });
  const fn = vi.fn();
  const stop = order.computed.due.subscribe(fn);
  currency.set({ rate: 3 });
  order.set({ active: false });
  cart.set({ qty: 1 });
  expect(fn.mock.calls.map(([v]) => v)).toEqual([600, 0]);
  stop();
});

it("tracks equal branches lazily, recovers after failure and unsubscribes", () => {
  const calc = vi.fn((s: { left: boolean; x: number; y: number }) => {
    const v = s.left ? s.x : s.y;
    if (!v) throw Error("missing");
    return v;
  });
  const model = createNexus({
    state: { left: true, x: 1, y: 1 },
    computed: { current: calc },
  });
  const field = model.computed.current;
  expect(calc).not.toHaveBeenCalled();
  const fn = vi.fn(),
    err = vi.fn();
  const stops = Array.from({ length: 10 }, () => field.subscribe(fn, err));
  model.set({ left: false });
  model.set({ x: 4 });
  expect(fn).not.toHaveBeenCalled();
  model.set({ y: 0 });
  expect(err).toHaveBeenCalledTimes(10);
  model.set({ y: 1 });
  expect(fn).toHaveBeenCalledTimes(10);
  expect(calc).toHaveBeenCalledTimes(4);
  stops.forEach((stop) => stop());
  model.set({ y: 3 });
  expect(calc).toHaveBeenCalledTimes(4);
  expect(field.get()).toBe(3);
});
it("prevents stale notifications after nested writes", () => {
  const n = createNexus({ state: { x: 0 }, computed: { x2: (s) => s.x * 2, all: (s) => s } });
  const field = n.computed.x2;
  const got: number[] = [];
  field.subscribe((v) => {
    if (v === 2) n.set({ x: 2 });
  });
  field.subscribe((v) => got.push(v));
  const original = n.computed.all.get();
  expect(original).toBe(n.get());
  n.set({ x: 1 });
  expect(got).toEqual([4]);
  expect(n.computed.all.get()).toBe(n.get());
});
it("checks duplicate keys and guards cycles", () => {
  type Cycle = { a: number; b: number };
  const pair = createComputed<typeof state, Cycle>({ a: (_, c) => c.b, b: (_, c) => c.a });
  const model = createNexus({ state, computed: [pair] });
  expect(() => model.computed.a.get()).toThrow(/cycle/);
  // @ts-expect-error fields cannot shadow state
  expect(() => createNexus({ state, computed: { price: () => 1 } })).toThrow(/Conflicting/);
});

it("tracks a diamond once, detaches inactive dependencies and preserves shared values", () => {
  const currency = createNexus({ state: { rate: 2 } });
  const watch = vi.spyOn(currency, "subscribe");
  const calculate = vi.fn((s: { x: number }) => s.x * 2);
  const fields = createComputed<
    { x: number; convert: boolean },
    { a: number; b: number; c: number; d: number },
    { currency: typeof currency }
  >({
    a: calculate,
    b: (_, c) => c.a + 1,
    c() {
      return this.computed.a + 2;
    },
    d: (s, c, deps) => (c.b + c.c) * (s.convert ? deps.currency.rate : 1),
  });
  const store = createNexus({
    state: { x: 1, convert: false },
    computed: fields,
    deps: { currency },
  });
  const cb = vi.fn();
  const stop = store.computed.d.subscribe(cb);
  expect(watch).not.toHaveBeenCalled();
  store.set({ convert: true });
  currency.set({ rate: 3 });
  store.set({ x: 2 });
  store.set({ convert: false });
  currency.set({ rate: 4 });
  expect(cb.mock.calls.map(([n]) => n)).toEqual([14, 21, 33, 11]);
  expect(calculate).toHaveBeenCalledTimes(2);
  stop();
});

it("resolves fields and actions across independent groups in either order", () => {
  type Fields = Computed<typeof state, Amounts>;
  type Actions = { add(): void; amount(): number };
  const prices = createComputed<typeof state, Pick<Amounts, "subtotal">>({
    subtotal: s => s.price * s.qty,
  });
  const discounts: Pick<Fields, "total"> = {
    total() {
      return this.computed.subtotal * (1 - this.state.discount);
    },
  };
  const checkout = createActs<typeof state, Actions>((get, set) => ({
    add() { set({ qty: get("qty") + 1 }); },
  }));
  const payment = createActs<typeof state, Actions, Amounts>((_, __, fields) => ({
    amount() { return fields.total.get(); },
  }));
  const first = createNexus({ state, computed: [prices, discounts], acts: [checkout, payment] });
  const second = createNexus({ state, computed: [discounts, prices], acts: [payment, checkout] });
  first.acts.add();
  expect(first.acts.amount()).toBe(270);
  expect(second.acts.amount()).toBe(180);
});

it("reads live deps from action arguments and methods with or without computed", () => {
  const cart = createNexus({ state, computed: definitions });
  const deps = { cart };
  const order = createNexus({
    state: { rate: 2 },
    deps,
    computed: { due: (s, _, d) => s.rate * d.cart.total },
    acts: (_, __, fields, d) => ({
      read: () => [fields.due.get(), d.cart.total],
      price() { return this.deps.cart.price; },
    }),
  });
  const plain = createReactNexus({
    state: {},
    deps,
    acts: (_, __, ___, d) => ({ read: () => d.cart.total }),
  });
  expect(order.acts.read()).toEqual([360, 180]);
  cart.set({ price: 200 });
  expect(order.acts.price()).toBe(200);
  expect(plain.acts.read()).toBe(360);
  expect(order.acts.read()).toEqual([720, 360]);
  expect(Object.keys(order.acts)).toEqual(["read", "price"]);
});

it("identifies library errors and preserves user exceptions", () => {
  const cases = [
    ["RESERVED_ACTION", () => createNexus({ state, deps: {}, acts: () => ({ deps() {} }) } as never)],
    ["COMPUTED_CONFLICT", () => createNexus({ state, computed: { qty: () => 0 } } as never)],
    ["INVALID_COMPUTED", () => createNexus({ state, computed: { total: 0 } } as never)],
    ["READ_ONLY_COMPUTED", () => createNexus({ state, computed: definitions }).set({ total: 0 } as never)],
    ["COMPUTED_CYCLE", () => {
      const fields: Computed<typeof state, { total: number }> = { total: (_, c) => c.total };
      createNexus({ state, computed: fields }).computed.total.get();
    }],
  ] as const;
  for (const [code, run] of cases) {
    expect(run).toThrow(expect.objectContaining({ name: "nexus-state", code }));
  }
  const problem = Error("user calculation");
  const field = createNexus({ state, computed: { bad: () => { throw problem; } } }).computed.bad;
  const report = vi.fn();
  const off = field.subscribe(vi.fn(), report);
  expect(report.mock.calls[0]![0]).toBe(problem);
  off();
});
