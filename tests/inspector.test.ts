import { afterEach, expect, it, vi } from "vitest";
import { createNexus } from "../src";

const key = Symbol.for("nexus-state.devtools.v1");
const request = Symbol.for("nexus-state.devtools.record.v1");
const api = () => Reflect.get(window, key);
afterEach(() => {
  api()?.stop();
  Reflect.deleteProperty(window, request);
  vi.useRealTimers();
});

it("does not install a recorder for a normal development store", () => {
  const store = createNexus({ state: { count: 0 } });
  store.set({ count: 1 });
  expect(api()).toBeUndefined();
});

it("records notified keys after batching and middleware without exposing values", () => {
  Reflect.set(window, request, true);
  const store = createNexus({
    state: { count: 0, text: "private", derived: 0 },
    acts: (_get, set) => ({
      edit() {
        set({ count: 1 });
        set({ text: "secret" });
      },
    }),
  });
  store.middleware((_prev, next) => ({ ...next, derived: next.count * 2 }));
  const listener = vi.fn();
  const off = store.subscribe(listener, ["count", "text"]);
  store.acts.edit();
  store.set({ count: 1 });
  const result = api().read(0, 1);
  expect(result.events).toEqual([
    { id: 1, seq: 1, keys: ["count", "derived", "text"], total: 3 },
  ]);
  expect(result.fields[0]).toEqual({
    key: "count",
    kind: "number",
    subscriptions: 1,
  });
  expect(JSON.stringify(result)).not.toMatch(/secret|private/);
  expect(listener).toHaveBeenCalledTimes(1);
  off();
  expect(api().read(1, 1).fields[0].subscriptions).toBe(0);
  api().stop();
  store.set({ count: 2 });
  expect(store.get("derived")).toBe(4);
  expect(api()).toBeUndefined();
});

it("does not invoke property getters, bounds history and expires abandoned recordings", () => {
  vi.useFakeTimers();
  Reflect.set(window, request, true);
  const store = createNexus({ state: { x: 0 } });
  for (let x = 1; x <= 300; x++) store.set({ x });
  const getter = vi.fn();
  Object.defineProperty(store.get(), "hidden", {
    enumerable: true,
    get: getter,
  });
  const result = api().read(0, 1);
  expect(result.events).toHaveLength(256);
  expect(result.dropped).toBe(44);
  expect(getter).not.toHaveBeenCalled();
  vi.advanceTimersByTime(30001);
  expect(api()).toBeUndefined();
});
