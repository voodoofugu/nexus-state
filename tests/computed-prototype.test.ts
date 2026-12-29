import { expect, it, vi } from "vitest";
import { createComputedNexus } from "../experiments/computed";

it("lazily shares one computation across dynamic branches and consumers", () => {
  const calc = vi.fn((s: { left: boolean; x: number; y: number }) => (s.left ? s.x : s.y));
  const n = createComputedNexus({ state: { left: true, x: 1, y: 3 }, computed: { value: calc } });
  n.set({ x: 2 });
  expect(calc).not.toHaveBeenCalled();
  const a = vi.fn(),
    b = vi.fn();
  const stop = n.subscribe(a, ["value"]);
  const other = n.subscribe(b, ["value"]);
  expect(n.get().value).toBe(2);
  expect(calc).toHaveBeenCalledTimes(1);
  n.set({ y: 4 });
  n.set({ left: false });
  n.set({ x: 5 });
  n.set({ y: 6 });
  n.set({ left: true });
  expect(calc).toHaveBeenCalledTimes(4);
  expect(a.mock.calls.map(([s]) => s.value)).toEqual([4, 6, 5]);
  expect(b).toHaveBeenCalledTimes(3);
  stop();
  other();
  n.set({ x: 7 });
  expect(calc).toHaveBeenCalledTimes(4);
  expect(n.get("value")).toBe(7);
});

it("composes selectors, suppresses equal outputs and preserves array identity", () => {
  const sort = vi.fn((xs: number[]) => xs.slice().sort());
  const n = createComputedNexus<{ xs: number[]; other: number }, { sorted: number[]; size: number }>({
    state: { xs: [2, 1], other: 0 },
    computed: { sorted: (s) => sort(s.xs), size: (s) => s.sorted.length },
  });
  const before = n.get().sorted;
  const cb = vi.fn();
  n.subscribe(cb, ["size"]);
  n.set({ other: 1 });
  expect(n.get("sorted")).toBe(before);
  expect(sort).toHaveBeenCalledTimes(1);
  n.set({ xs: [4, 3] });
  expect(cb).not.toHaveBeenCalled();
  n.set({ xs: [1] });
  expect(cb).toHaveBeenCalledOnce();
  expect(JSON.stringify(n.get())).toBe('{"xs":[1],"other":1}');
  expect(() => n.set({ size: 2 } as never)).toThrow(/Read-only/);
});

it("detects cycles and retries after exceptions", () => {
  const n = createComputedNexus<{ bad: boolean }, { a: number; b: number }>({
    state: { bad: true },
    computed: { a: (s) => (s.bad ? s.b : 1), b: (s) => s.a + 1 },
  });
  expect(() => n.get("a")).toThrow(/cycle/);
  n.set({ bad: false });
  expect(n.get("b")).toBe(2);
  const m = createComputedNexus({
    state: { x: 1 },
    computed: {
      answer: (s) => {
        if (!s.x) throw Error("zero");
        return 2 / s.x;
      },
    },
  });
  const log: unknown[] = [];
  m.subscribe(
    (s) => {
      try {
        log.push(s.answer);
      } catch {
        log.push("failed");
      }
    },
    ["answer"],
  );
  m.set({ x: 0 });
  m.set({ x: 1 });
  expect(log).toEqual(["failed", 2]);
});

it("reads inside batched actions and reports the final value with provenance", () => {
  const n = createComputedNexus({
    state: { price: 10, qty: 1 },
    computed: { total: (s) => s.price * s.qty },
    acts: (get, set) => ({
      order() {
        set({ qty: 2 });
        const subtotal = get("total");
        set({ price: 11 });
        return subtotal;
      },
    }),
  });
  const cb = vi.fn();
  n.subscribe(cb, ["total", "price"]);
  expect(n.acts.order()).toBe(20);
  expect(n.get("total")).toBe(22);
  expect(cb).toHaveBeenCalledOnce();
  expect(cb.mock.calls[0][1].source).toBe("order");
  n.reset();
  expect(n.get().total).toBe(10);
});

it("switches nested dependencies without notifying on an equal branch", () => {
  const n = createComputedNexus<{ x: number; y: number; left: boolean }, { current: number; twice: number }>({
    state: { x: 1, y: 1, left: true },
    computed: { current: (s) => (s.left ? s.x : s.y), twice: (s) => s.current * 2 },
  });
  const cb = vi.fn();
  const stop = n.subscribe(cb, ["twice"]);
  n.set({ left: false });
  n.set({ x: 2 });
  expect(cb).not.toHaveBeenCalled();
  n.set({ y: 3 });
  expect(cb).toHaveBeenCalledOnce();
  expect(n.get("twice")).toBe(6);
  stop();
  n.set({ y: 4 });
  expect(cb).toHaveBeenCalledOnce();
});

it("tracks enumeration and skips unrelated updates for static fields", () => {
  const n = createComputedNexus({
    state: { x: 1, y: 2 },
    computed: {
      object: (s) => ({ number: s.x }),
      sum: (s) => Object.values(s).reduce((a, b) => a + b, 0),
    },
  });
  const object = n.get("object");
  const cb = vi.fn();
  n.subscribe(cb, ["sum"]);
  n.set({ y: 3 });
  expect(n.get("object")).toBe(object);
  expect(n.get("sum")).toBe(4);
  expect(cb).toHaveBeenCalledOnce();
});
