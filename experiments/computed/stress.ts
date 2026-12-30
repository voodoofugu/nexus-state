import { computed } from "./index";
import { createNexus } from "../../src/index";
import assert from "node:assert/strict";

const store = createNexus({ state: { x: 1, y: 1, left: true } });
let active = 0;
const original = store.subscribe;
store.subscribe = (fn, keys) => {
  const stop = original(fn, keys);
  active++;
  return () => {
    active--;
    stop();
  };
};
let calls = 0;
const base = computed(store, (s) => (s.left ? s.x : s.y));
const total = computed(store, () => {
  calls++;
  return base.get() * 2;
});
function churn(rounds: number) {
  for (let i = 0; i < rounds; i++) {
    const field = i % 2 ? total : computed(store, () => base.get() + 1);
    let deliveries = 0;
    const stops = Array.from({ length: 10 }, () => field.subscribe(() => deliveries++));
    assert.equal(active, 1);
    store.set({ left: !store.get("left"), x: i + 2, y: i + 2 });
    assert.equal(deliveries, 10);
    stops.forEach((stop) => stop());
    assert.equal(active, 0);
    const before = calls;
    store.set({ x: 1, y: 1 });
    assert.equal(calls, before);
  }
  global.gc!();
  return process.memoryUsage().heapUsed;
}
const before = churn(10000);
for (let pass = 1; pass <= 10; pass++) {
  const delta = churn(10000) - before;
  console.log(JSON.stringify({ subscriptions: pass * 100000, active, delta }));
}
