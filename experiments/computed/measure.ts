import { createNexus } from "../../src/index";
import { computed, createComputedNexus } from "./index";
import assert from "node:assert/strict";
if (!global.gc) throw Error("Run with --expose-gc");
function heap() {
  global.gc!();
  return process.memoryUsage().heapUsed;
}
const data = Array.from({ length: 10000 }, (_, i) => i % 97);
let calls = 0;
let deliveries = 0;
const consume = (value: number) => {
  if (value >= 0) deliveries++;
};
const cheap = process.env.CHEAP === "1";
const project = ({ x }: { x: number }) => {
  calls++;
  if (cheap) return x + 1;
  let count = 0;
  for (const n of data) if (n < x) count++;
  return count;
};
export function measureStores(previous?: typeof createComputedNexus, old?: typeof computed) {
  const modes = ["plain", "unused", "raw", "acts", "manual", "computed", "standalone", "diamond"];
  if (previous) modes.push("previous");
  if (old) modes.push("old");
  for (let pass = 0; pass < 3; pass++)
    for (const n of [1, 10, 100]) {
      for (let i = 0; i < modes.length; i++) {
        const mode = modes[(pass + i) % modes.length];
        if (n !== 1 && (mode === "plain" || mode === "unused")) continue;
        const make = () => {
          const state = { tick: 0, x: 0 };
          if (mode === "plain" || mode === "raw") {
            const store = createNexus({ state });
            if (mode === "raw")
              for (let j = 0; j < n; j++) store.subscribe((s) => consume(project(s)), ["x"]);
            return store;
          }
          if (mode === "manual") {
            const store = createNexus({ state, acts: (get) => ({ count: () => project(get()) }) });
            // Fixed dependencies and consumers, with a single dispatch point.
            const callbacks = Array.from({ length: n }, () => (value: number) => consume(value));
            store.subscribe(() => {
              const value = store.acts.count();
              callbacks.forEach((fn) => fn(value));
            }, ["x"]);
            return store;
          }
          if (mode === "acts") {
            const store = createNexus({ state, acts: (get) => ({ count: () => project(get()) }) });
            for (let j = 0; j < n; j++) store.subscribe(() => consume(store.acts.count()), ["x"]);
            return store;
          }
          if (mode === "diamond") {
            const store = createNexus({ state });
            const shared = computed(store, project);
            const left = computed(store, () => shared.get() * 2);
            const right = computed(store, () => shared.get() + 1);
            const field = computed(store, () => left.get() + right.get());
            for (let j = 0; j < n; j++) field.subscribe((value) => consume(value));
            return Object.assign(store, { field });
          }
          if (mode === "standalone" || mode === "old") {
            const store = createNexus({ state });
            const field = (mode === "old" ? old! : computed)(store, project);
            for (let j = 0; j < n; j++) field.subscribe((value) => consume(value));
            return Object.assign(store, { field });
          }
          const create = mode === "previous" ? previous! : createComputedNexus;
          const store = create({ state, computed: { value: project } });
          if (mode !== "unused")
            for (let j = 0; j < n; j++) store.subscribe((s) => consume(s.value), ["value"]);
          return store;
        };
        const instance = make();
        const count = cheap ? 10000 : Math.ceil(3000 / n);
        const measure = (key: "x" | "tick") => {
          calls = deliveries = 0;
          const start = performance.now();
          for (let j = 0; j < count; j++) instance.set({ [key]: 1 + (j % 80) });
          const time = ((performance.now() - start) * 1000) / count;
          const active = key === "x" && mode !== "plain" && mode !== "unused";
          assert.equal(calls, active ? count * (mode === "raw" || mode === "acts" ? n : 1) : 0);
          assert.equal(deliveries, active ? count * n : 0);
          return time;
        };
        const median = (key: "x" | "tick") => {
          measure(key);
          return Array.from({ length: 7 }, () => measure(key)).sort((a, b) => a - b)[3];
        };
        const tick = median("tick"),
          change = median("x");
        const size = n === 100 ? 300 : 3000;
        const start = heap();
        const stores = Array.from({ length: size }, make);
        const bytes = (heap() - start) / size;
        assert.equal(stores[0].get("x"), 0);
        stores.length = 0;
        heap();
        console.log(JSON.stringify({ mode, n, pass, cheap, tick, change, bytes }));
      }
    }
}
