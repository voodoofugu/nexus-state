import { createNexus } from "../../src/index";
import { computed, createComputedNexus } from "./index";
import { createNexus as declare, select, withSelect } from "./declarations";
import { createNexus as entry } from "./computed-entry";
import { createNexus as optional, createComputed } from "./optional";
import { createModel } from "./model";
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
  const modes = process.env.DELIVERY
    ? [
        "plain",
        "optional",
        "helperPlain",
        "raw",
        "declared",
        "entry",
        "helper",
        "methods",
        "dependencies",
        "chain",
      ]
    : process.env.API
      ? [
          "plain",
          "optional",
          "methodOnly",
          "unusedField",
          "raw",
          "manual",
          "standalone",
          "declared",
          "direct",
          "array",
          "method",
          "tuple",
          "chain",
        ]
      : ["plain", "unused", "raw", "acts", "manual", "computed", "standalone", "diamond"];
  if (previous) modes.push("previous");
  if (old) modes.push("old");
  for (let pass = 0; pass < 3; pass++)
    for (const n of [1, 10, 100]) {
      for (let i = 0; i < modes.length; i++) {
        const mode = modes[(pass + i) % modes.length];
        const inactive = ["plain", "helperPlain", "optional", "methodOnly", "unusedField", "unused"].includes(
          mode,
        );
        if (n !== 1 && inactive) continue;
        const make = () => {
          const state = { tick: 0, x: 0 };
          if (mode === "helperPlain") return optional({ state });
          if (mode === "helper" || mode === "entry" || mode === "methods" || mode === "dependencies") {
            const store =
              mode === "helper"
                ? optional({
                    state,
                    computed: createComputed<typeof state, { value: number }>({ value: project }),
                  })
                : mode === "entry"
                  ? entry({ state, computed: { value: project } })
                  : mode === "methods"
                    ? createModel({
                        state,
                        computed: {
                          value() {
                            return project(this.state);
                          },
                        },
                      })
                    : createModel({
                        state,
                        dependencies: { currency: createNexus({ state: { rate: 2 } }) },
                        computed: {
                          value() {
                            return project(this.state) * this.dependencies.currency.rate;
                          },
                        },
                      });
            for (let j = 0; j < n; j++) store.computed.value.subscribe((value) => consume(value));
            return store;
          }
          if (mode === "optional") return declare({ state });
          if (mode === "methodOnly") return withSelect(createNexus({ state }));
          if (mode === "unusedField") return declare({ state, computed: { value: project } });
          if (mode === "declared") {
            const store = declare({ state, computed: { value: project } });
            for (let j = 0; j < n; j++) store.computed.value.subscribe((value) => consume(value));
            return store;
          }
          if (mode === "chain") {
            type Values = { base: number; tax: number; total: number };
            const store = declare({
              state,
              computed: {
                base: project,
                tax: (_, c: Values) => c.base * 0.1,
                total: (_, c: Values) => c.base + c.tax,
              },
            });
            for (let j = 0; j < n; j++) store.computed.total.subscribe((value) => consume(value));
            return store;
          }
          if (["direct", "array", "method", "tuple"].includes(mode)) {
            const store = createNexus({ state });
            const field =
              mode === "direct"
                ? select(store, project)
                : mode === "array"
                  ? select(project, [store])
                  : mode === "method"
                    ? withSelect(store).select(project)
                    : select(([a, b]) => project(a) * b.rate, [store, createNexus({ state: { rate: 2 } })]);
            for (let j = 0; j < n; j++) field.subscribe((value) => consume(value));
            return Object.assign(store, { field });
          }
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
          const active = key === "x" && !inactive;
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
        const begin = performance.now();
        const stores = Array.from({ length: size }, make);
        const createUs = ((performance.now() - begin) * 1000) / size;
        const bytes = (heap() - start) / size;
        assert.equal(stores[0].get("x"), 0);
        stores.length = 0;
        heap();
        console.log(JSON.stringify({ mode, n, pass, cheap, tick, change, createUs, bytes }));
      }
    }
}
