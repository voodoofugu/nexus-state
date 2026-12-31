import { afterEach, expect, it, vi } from "vitest";
import { createNexus } from "../src";

const key = Symbol.for("nexus-state.devtools.v1");
const available = Symbol.for("nexus-state.devtools.available.v1");
const request = Symbol.for("nexus-state.devtools.record.v1");
const api = () => Reflect.get(window, key);
afterEach(() => {
  api()?.stop();
  Reflect.deleteProperty(window, available);
  Reflect.deleteProperty(window, request);
  vi.useRealTimers();
});

it("does not install a recorder for a normal development store", () => {
  const store = createNexus({ state: { count: 0 } });
  store.set({ count: 1 });
  expect(Reflect.get(window, available)).toBe(true);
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
    {
      id: 1,
      seq: 1,
      action: "edit",
      keys: ["count", "derived", "text"],
      total: 3,
    },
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

it("restores notification scope across nested dispatches and thrown observers", () => {
  Reflect.set(window, request, true);
  const a = createNexus({ state: { x: 0 } });
  const b = createNexus({ state: { x: 0 } });
  const seen: number[] = [];
  b.subscribe(() => seen.push(api().active), ["x"]);
  a.subscribe(() => {
    seen.push(api().active);
    b.set({ x: 2 });
    seen.push(api().active);
    throw new Error("observer");
  }, ["x"]);
  expect(() => a.set({ x: 1 }, "private-source")).toThrow("observer");
  expect(seen).toEqual([1, 2, 1]);
  expect(api().active).toBe(0);
  expect(JSON.stringify(api().read())).not.toContain("private-source");
});

it("clears the action name and notification scope when a batched observer throws", () => {
  Reflect.set(window, request, true);
  const store = createNexus({
    state: { count: 0 },
    acts: (_, set) => ({
      save() {
        set({ count: 1 }, { source: "private", meta: { token: "secret" } });
      },
    }),
  });
  const off = store.subscribe(() => {
    throw new Error("observer");
  }, ["count"]);
  expect(() => store.acts.save()).toThrow("observer");
  expect(api().active).toBe(0);
  off();

  const observer = vi.fn();
  store.subscribe(observer, ["count"]);
  store.set({ count: 2 });
  expect(observer).toHaveBeenCalledWith({ count: 2 }, undefined);
  const { events } = api().read();
  expect(events[0].action).toBe("save");
  expect(events[1]).not.toHaveProperty("action");
  expect(JSON.stringify(events)).not.toMatch(/private|secret/);
});

it("reports direct computed subscribers without evaluating or subscribing to fields", () => {
  Reflect.set(window, request, true);
  const formula = vi.fn((state: { n: number }) => state.n * 2);
  const store = createNexus({ state: { n: 1 }, computed: { double: formula } });
  const field = () => api().read(0, 1).fields[1];
  expect(field()).toEqual({ key: "double", kind: "computed", subscriptions: 0 });
  expect(Object.getOwnPropertyDescriptor(store.computed, "double")?.get).toBeDefined();
  expect(formula).not.toHaveBeenCalled();
  const off = store.computed.double.subscribe(() => {});
  expect(field().subscriptions).toBe(1);
  expect(formula).toHaveBeenCalledTimes(1);
  off();
  expect(field().subscriptions).toBe(0);
  expect(api().read(0, 1).fields[0].subscriptions).toBe(0);
  api().stop();
  expect(store.computed.double.get()).toBe(2);
});
