import { createNexus } from "../../src/index";
import { createComputedNexus } from "./index";
import assert from "node:assert/strict";
if (!global.gc) throw Error("Run with --expose-gc");
function heap() {
  global.gc!();
  return process.memoryUsage().heapUsed;
}
const data = Array.from({ length: 10000 }, (_, i) => i % 97);
let calls = 0;
const project = ({ x }: { x: number }) => {
  calls++;
  let count = 0;
  for (const n of data) if (n < x) count++;
  return count;
};
const modes = ["plain", "unused", "raw", "computed"];
for (let pass = 0; pass < 3; pass++)
  for (const n of [1, 10, 100]) {
    for (let i = 0; i < modes.length; i++) {
      const mode = modes[(pass + i) % modes.length];
      if (n !== 1 && (mode === "plain" || mode === "unused")) continue;
      const make = () => {
        const state = { tick: 0, x: 0 };
        if (mode === "plain" || mode === "raw") {
          const store = createNexus({ state });
          if (mode === "raw") for (let j = 0; j < n; j++) store.subscribe((s) => project(s), ["x"]);
          return store;
        }
        const store = createComputedNexus({ state, computed: { value: project } });
        if (mode === "computed") for (let j = 0; j < n; j++) store.subscribe((s) => void s.value, ["value"]);
        return store;
      };
      const instance = make();
      const count = Math.ceil(3000 / n);
      const measure = (key: "x" | "tick") => {
        calls = 0;
        const start = performance.now();
        for (let j = 0; j < count; j++) instance.set({ [key]: 1 + (j % 80) });
        const time = ((performance.now() - start) * 1000) / count;
        assert.equal(
          calls,
          key === "tick" ? 0 : mode === "raw" ? count * n : mode === "computed" ? count : 0,
        );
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
      console.log(JSON.stringify({ mode, n, pass, tick, change, bytes }));
    }
  }
