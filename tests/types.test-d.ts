/* Compile-only sanity checks for public-API type inference. Not shipped. */
import { createNexus, createActs, persist } from "../src";
import { createReactNexus } from "../src/react";
import type { PersistOptions, EqualityFn } from "../src";

// --- 1. No generics at all: S and A are both inferred ---
const a = createNexus({
  state: { count: 0, name: "x" },
  acts: (get, set) => ({
    inc() {
      set((s) => ({ count: s.count + 1 }));
      this.log(); // cross-action `this` call is typed
    },
    log() {
      console.log(get("count"));
    },
  }),
});
a.acts.inc();
a.acts.log();
const n: number = a.get("count");
// @ts-expect-error unknown act is rejected
a.acts.nope();
// @ts-expect-error unknown key is rejected
a.get("missing");

// --- 2. React nexus without the second (acts) generic — the reported bug ---
const r = createReactNexus({
  state: { count: 0 },
  acts: (_get, set) => ({
    inc() {
      set((s) => ({ count: s.count + 1 }));
    },
  }),
});
r.acts.inc();
// @ts-expect-error still type-safe without explicit A
r.acts.missing();

// useSelector: keys auto-tracked, result type inferred, optional isEqual (2nd arg).
const doubled: number = r.useSelector((s) => s.count * 2);
void doubled;
// "shallow" string shorthand:
const ids: number[] = r.useSelector((s) => [s.count], "shallow");
void ids;
// custom comparator, typed against the result:
r.useSelector(
  (s) => [s.count],
  (prev, next) => prev.length === next.length && prev[0] === next[0]
);
// @ts-expect-error comparator must match the selector result type
r.useSelector((s) => s.count, (a: string, b: string) => a === b);
// @ts-expect-error only "shallow" is a valid string strategy
r.useSelector((s) => s.count, "deep");
const numberEq: EqualityFn<number> = (a, b) => a === b;
void numberEq;

// subscribe still requires explicit dependencies (low-level primitive).
// @ts-expect-error subscribe requires dependencies
a.subscribe((state) => void state.count);

// --- 3. No acts at all: acts is empty, not `any` ---
const b = createNexus({ state: { ok: true } });
// @ts-expect-error acts is `Record<string, never>`
b.acts.anything();

// --- 4. set context shapes + middleware unsubscribe + root persist export ---
a.set({ count: 1 }, "server");
a.set({ count: 2 }, { source: "server", meta: { id: 1 } });
const off = a.middleware((_p, next) => next);
off();
a.subscribe((state, ctx) => {
  void state.count;
  void ctx?.source;
}, ["count"]);
const persistOptions: PersistOptions<{ count: number; name: string }> = {
  key: "types",
};
persist(a, persistOptions);

// --- 5. createActs slice with typed cross-slice `this` ---
type S = { count: number };
type A = { inc(): void; twice(): void };
const slice = createActs<S, A>(function (_get, set) {
  return {
    inc() {
      set((s) => ({ count: s.count + 1 }));
    },
    twice() {
      this.inc();
      this.inc();
    },
  };
});
createNexus<S, A>({ state: { count: 0 }, acts: slice });
createNexus<S, A>({ state: { count: 0 }, acts: [slice] });

export { a, r, b, n };

import { createComputed, type Computed } from "../src";
const prices = { price: 10, quantity: 2 };
const priceFields = createComputed(prices, {
  subtotal() {
    return this.state.price * this.state.quantity;
  },
  total() {
    return this.computed.subtotal * 0.9;
  },
});
const purchase = createNexus({
  state: prices,
  computed: priceFields,
  acts: (_, set, computed) => ({
    update() {
      set({ quantity: 3 });
      return computed.total.get();
    },
  }),
});
const amount: number = purchase.acts.update();
// @ts-expect-error inferred method type is numeric
const wrongAmount: string = purchase.computed.total.get();
// @ts-expect-error computed values stay outside the raw state
purchase.set({ total: 0 });
// @ts-expect-error read-only handles
purchase.computed.total.set(2);
const mixed: Computed<typeof prices, { subtotal: number; total: number }> = {
  subtotal: (s) => s.price * s.quantity,
  total() {
    return this.computed.subtotal;
  },
};
const named = createReactNexus({
  state: prices,
  deps: { purchase },
  computed: {
    sum: (s, _, deps) => s.price + deps.purchase.total,
  },
});
const sum: number = named.computed.sum.get();
// @ts-expect-error dependencies are strongly typed
const wrongSum: string = named.computed.sum.get();
const inlineArrow = createNexus({ state: prices, computed: { twice: (s) => s.price * 2 } });
// @ts-expect-error field name is checked
inlineArrow.computed.missing.get();
const oldSlice = createActs((get, set) => ({
  start() {
    set({ count: get("count") + 1 });
  },
}));
createNexus({ state: { count: 1 }, acts: [oldSlice] });

const labels = createComputed(prices, { label: (s: typeof prices) => String(s.quantity) });
const grouped = [priceFields, labels] as const;
const groupedStore = createNexus({ state: prices, computed: grouped });
const label: string = groupedStore.computed.label.get();

const deps = { purchase };
const reader = createActs<typeof prices, { read(): number }, {}, typeof deps>(
  (_, __, ___, sources) => ({
    read() { return this.deps.purchase.total + sources.purchase.price; },
  })
);
const withDeps = createNexus({ state: prices, deps, acts: [reader] });
const derivedPrice: number = withDeps.acts.read();
createNexus({
  state: prices,
  deps,
  acts: (_, __, ___, sources) => ({
    // @ts-expect-error deps expose only declared fields
    missing: () => sources.purchase.notAField,
  }),
});

// @ts-expect-error [nexus-state] reserved action on a store with deps
createNexus({ state: prices, deps, acts: () => ({ deps: () => 1 }) });
// @ts-expect-error [nexus-state] reserved action in a group
createReactNexus({ state: prices, deps, acts: [() => ({ deps: () => 1 })] });
// @ts-expect-error empty deps still reserves the name
createNexus({ state: prices, deps: {}, computed: priceFields, acts: () => ({ deps: () => 1 }) });
const conflict = { state: prices, deps, acts: () => ({ deps: () => 1 }) };
// @ts-expect-error named options cannot bypass the check
createNexus(conflict);
createNexus({ state: prices, acts: () => ({ deps: () => 1 }) }).acts.deps();
createNexus({ state: prices, computed: priceFields, acts: () => ({ deps: () => 1 }) }).acts.deps();
const plainOptions: Parameters<typeof createNexus>[0] = { state: prices };
