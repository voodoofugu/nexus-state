import { track } from "../../src/track";
import { createNexus } from "../../src/index";
import type { Getter, Nexus, Setter, Observer, Dependencies, UpdateContext } from "../../src/index";

type Fields = Record<string, unknown>;
export type Definitions<S, D> = {
  [K in keyof D]: (state: Readonly<S & NoInfer<D>>) => D[K];
};
export type ComputedOptions<S, D, A> = {
  state: S;
  computed: Definitions<S, D>;
  acts?: (get: Getter<S & Readonly<D>>, set: Setter<S>) => A;
};
export type ComputedNexus<S, D, A> = Omit<Nexus<S, A>, "get" | "subscribe"> &
  Pick<Nexus<S & Readonly<D>, A>, "get" | "subscribe">;

type Entry = {
  evaluating?: boolean;
  inputs?: Map<string, unknown> | undefined;
  value?: unknown;
};

// Experimental, opt-in adapter. Only raw fields participate in writes and snapshots.
type Results<C extends Record<string, (s: never) => unknown>> = { [K in keyof C]: ReturnType<C[K]> };
export function createComputedNexus<
  S extends Fields,
  C extends Record<string, (s: Readonly<S>) => unknown>,
  A extends Fields = Record<string, never>,
>(options: {
  state: S;
  computed: C;
  acts?: (get: Getter<S & Readonly<Results<C>>>, set: Setter<S>) => A;
}): ComputedNexus<S, Results<C>, A>;
export function createComputedNexus<
  S extends Fields,
  D extends Fields,
  A extends Fields = Record<string, never>,
>(options: ComputedOptions<S, D, A>): ComputedNexus<S, D, A>;
export function createComputedNexus<
  S extends Fields,
  D extends Fields,
  A extends Fields = Record<string, never>,
>(options: ComputedOptions<S, D, A>): ComputedNexus<S, D, A> {
  type View = S & Readonly<D>;
  const definitions: Definitions<S, D> = options.computed;
  const names = Object.keys(definitions);
  const has = (key: PropertyKey) => Object.prototype.hasOwnProperty.call(definitions, key);
  const entries = new Map<string, Entry>();
  for (const key of names) {
    if (key in options.state || key === "*") throw Error("Conflicting computed field " + key);
  }
  let previous: S | undefined;
  let view: View;

  function read(key: string, snapshot: View): unknown {
    let entry = snapshot === view ? entries.get(key) : undefined;
    if (!entry) {
      entry = {};
      if (snapshot === view) entries.set(key, entry);
    }
    if (entry.evaluating) throw Error("Computed cycle at " + key);
    entry.evaluating = true;
    try {
      if (entry.inputs) {
        let current = true;
        for (const [name, value] of entry.inputs) {
          if (!Object.is(snapshot[name], value)) {
            current = false;
            break;
          }
        }
        if (current) {
          return entry.value;
        }
      }
      const { value: result, keys } = track(snapshot, definitions[key]!);
      // Enumeration means all fields. Skip cross-snapshot reuse in that case.
      entry.inputs =
        keys[0] === "*" ? undefined : new Map(keys.map((k) => [String(k), snapshot[k]] as const));
      entry.value = result;
      return result;
    } catch (error) {
      entry.inputs = undefined;
      throw error;
    } finally {
      entry.evaluating = false;
    }
  }

  function expose(raw: S): View {
    if (raw === previous) return view;
    const next = { ...raw } as View;
    for (const key of names) {
      let ready = false,
        running = false,
        result: unknown;
      Object.defineProperty(next, key, {
        get() {
          if (!ready) {
            if (running) throw Error("Computed cycle at " + key);
            running = true;
            try {
              result = read(key, next);
              ready = true;
            } finally {
              running = false;
            }
          }
          return result;
        },
      });
    }
    previous = raw;
    return (view = next);
  }
  function getter(get: Getter<S>): Getter<View> {
    return ((key?: string) => {
      if (key !== undefined && !has(key)) return get(key);
      const state = expose(get());
      return key === undefined ? state : state[key];
    }) as Getter<View>;
  }
  const writable =
    (set: Setter<S>): Setter<S> =>
    (patch, ctx) => {
      set((state) => {
        const changes = typeof patch === "function" ? patch(state) : patch;
        for (const key of Object.keys(changes)) if (has(key)) throw Error("Read-only computed field " + key);
        return changes;
      }, ctx);
    };
  const raw = createNexus<S, A>({
    state: options.state,
    acts: (get: Getter<S>, set: Setter<S>) => options.acts?.(getter(get), writable(set)) ?? ({} as A),
  });
  const get = getter(raw.get);
  // Only active fields keep a subscription and a list of consumers.
  let active: Map<string, ReturnType<typeof channel<S, View, unknown>>> | undefined;
  function listen(key: string, fn: Observer<View>) {
    const current = active?.get(key);
    if (current) return current(fn);
    const start = channel(
      raw,
      () => get(key),
      () => {
        const fields = new Set<keyof S>();
        const seen = new Set<string>();
        function collect(name: string) {
          if (!has(name)) {
            fields.add(name);
            return;
          }
          if (seen.has(name)) return;
          seen.add(name);
          const inputs = entries.get(name)?.inputs;
          if (!inputs) fields.add("*");
          else inputs.forEach((_, input) => collect(input));
        }
        collect(key);
        return fields.has("*") ? ["*"] : Array.from(fields);
      },
      expose,
      () => active?.delete(key),
    );
    const stop = start(fn);
    (active ??= new Map()).set(key, start);
    return stop;
  }
  function subscribe(fn: Observer<View>, keys: Dependencies<View>) {
    if (keys[0] === "*" || !keys.some(has))
      return raw.subscribe((state, ctx) => fn(expose(state), ctx), keys as Dependencies<S>);
    if (keys.length === 1) return listen(String(keys[0]), fn);

    // Multiple fields can change in one action. Forward one complete snapshot.
    let delivered: View | undefined;
    const once: Observer<View> = (state, ctx) => {
      if (state === delivered) return;
      delivered = state;
      fn(state, ctx);
    };
    const stops: Array<() => void> = [];
    const stop = () => stops.forEach((off) => off());
    try {
      const plain = keys.filter((key) => !has(key)) as (keyof S)[];
      if (plain.length) stops.push(raw.subscribe((state, ctx) => once(expose(state), ctx), plain));
      for (const key of new Set(keys)) if (has(key)) stops.push(listen(String(key), once));
      return stop;
    } catch (error) {
      stop();
      throw error;
    }
  }
  return { ...raw, get, subscribe, set: writable(raw.set) };
}

type Source<S extends Fields> = Pick<Nexus<S, never>, "get" | "subscribe">;

// One upstream observer per active projection. Rewire even on equal outputs.
function channel<S extends Fields, V, T>(
  source: Source<S>,
  read: () => T,
  dependencies: () => Dependencies<S>,
  payload: (state: S, result: T) => V,
  release: () => void,
) {
  const listeners = new Map<number, Observer<V>>();
  let sequence = 0;
  let stop: (() => void) | undefined;
  let watched: Dependencies<S> = [];
  let last: T;
  let failed = false;

  function connect() {
    const keys = dependencies();
    if (stop && keys.length === watched.length && keys.every((key, i) => key === watched[i])) return;
    stop?.();
    watched = keys;
    stop = source.subscribe(update, keys);
  }
  function update(state: S, ctx?: UpdateContext) {
    if (!listeners.size) return;
    let result: T;
    try {
      result = read();
    } catch (error) {
      failed = true;
      connect();
      // Named fields report failures through their getter.
      const value = payload(state, last);
      for (const listener of Array.from(listeners.values())) listener(value, ctx);
      return;
    }
    connect();
    if (!failed && Object.is(last, result)) return;
    last = result;
    failed = false;
    const value = payload(state, result);
    for (const listener of Array.from(listeners.values())) listener(value, ctx);
  }
  return (fn: Observer<V>) => {
    if (!listeners.size) {
      last = read();
      failed = false;
      connect();
    }
    const id = ++sequence;
    listeners.set(id, fn);
    return () => {
      if (listeners.delete(id) && !listeners.size) {
        stop?.();
        stop = undefined;
        release();
      }
    };
  };
}

// A projection records synchronous reads only. Restore the parent in finally,
// including when a nested read fails.
type Upstream = {
  watch: (fn: Observer<unknown>, keys: string[]) => () => void;
  keys: string[];
};
type Graph = Map<object, Upstream>;
type Projection = {
  read: () => unknown;
  collect: (graph: Graph, seen: Set<Projection>) => void;
};
let record: ((node: Projection, value: unknown) => void) | undefined;
// A diamond may reach one node through several paths in a single read.
let traversal = 0;

export function computed<S extends Fields, T>(source: Source<S>, project: (state: Readonly<S>) => T) {
  let inputs: unknown[] | undefined;
  let enumerated: WeakSet<S> | undefined;
  let value: T;
  let keys: Dependencies<S> = [];
  let children: Map<Projection, unknown> | undefined;
  let evaluating = false;
  let checked = -1;
  let failure: { traversal: number; error: unknown } | undefined;
  const node: Projection = { read, collect };

  function collect(graph: Graph, seen: Set<Projection>) {
    if (seen.has(node)) return;
    seen.add(node);
    if (keys.length) {
      let entry = graph.get(source);
      if (!entry) {
        entry = { watch: source.subscribe, keys: [] };
        graph.set(source, entry);
      }
      for (const key of keys) {
        if (key === "*") entry.keys = ["*"];
        else if (entry.keys[0] !== "*" && !entry.keys.includes(String(key))) entry.keys.push(String(key));
      }
    }
    children?.forEach((_, child) => child.collect(graph, seen));
  }
  function read(): T {
    if (evaluating) throw Error("Computed cycle");
    if (checked === traversal) return value;
    if (failure?.traversal === traversal) throw failure.error;
    failure = undefined;
    const state = source.get();
    const parent = record;
    evaluating = true;
    try {
      let valid = enumerated?.has(state) || inputs?.every((input, i) => Object.is(input, state[keys[i]!]));
      if (valid && children) {
        for (const [child, previous] of children) {
          try {
            if (Object.is(previous, child.read())) continue;
          } catch {
            // Let the projection apply its own fallback for a failed child.
          }
          valid = false;
          break;
        }
      }
      if (!valid) {
        children = undefined;
        record = (child, input) => {
          (children ??= new Map()).set(child, input);
        };
        const result = track(state, project);
        keys = result.keys;
        enumerated = keys[0] === "*" ? new WeakSet([state]) : undefined;
        inputs = enumerated ? undefined : keys.map((key) => state[key]);
        value = result.value;
      }
      checked = traversal;
      return value;
    } catch (error) {
      failure = { traversal, error };
      keys = ["*"];
      inputs = undefined;
      enumerated = undefined;
      throw error;
    } finally {
      evaluating = false;
      record = parent;
    }
  }
  function get(): T {
    if (!record) {
      traversal++;
      return read();
    }
    const parent = record;
    try {
      const result = read();
      parent(node, result);
      return result;
    } catch (error) {
      // Preserve the edge so a failed dependency can trigger recovery.
      parent(node, Symbol());
      throw error;
    }
  }

  let sequence = 0;
  let listeners: Map<number, Observer<T>> | undefined;
  let errors: Map<number, Observer<unknown>> | undefined;
  let connected: Map<object, { keys: string[]; off: () => void }> | undefined;
  let last: T | undefined;
  let failed = false;

  function connect() {
    const graph: Graph = new Map();
    collect(graph, new Set());
    connected ??= new Map();
    connected.forEach(({ keys, off }, store) => {
      const next = graph.get(store)?.keys;
      if (next && keys.length === next.length && keys.every((k) => next.includes(k))) {
        graph.delete(store);
      } else {
        off();
        connected!.delete(store);
      }
    });
    graph.forEach(({ keys, watch }, store) => {
      connected!.set(store, { keys, off: watch(update, keys) });
    });
  }
  function deliver<V>(fn: Observer<V>, data: V, ctx?: UpdateContext) {
    try {
      fn(data, ctx);
    } catch (error) {
      console.error(error);
    }
  }
  function refresh(ctx?: UpdateContext, initial = false) {
    try {
      const result = get();
      connect();
      const changed = failed || !Object.is(last, result);
      failed = false;
      last = result;
      if (changed && !initial) Array.from(listeners!.values()).forEach((fn) => deliver(fn, result, ctx));
    } catch (error) {
      failed = true;
      connect();
      if ((errors?.size ?? 0) < listeners!.size) console.error(error);
      if (errors) Array.from(errors.values()).forEach((fn) => deliver(fn, error, ctx));
    }
  }
  function update(_: unknown, ctx?: UpdateContext) {
    if (listeners?.size) refresh(ctx);
  }
  return {
    get,
    subscribe(next: Observer<T>, error?: Observer<unknown>) {
      const id = ++sequence;
      (listeners ??= new Map()).set(id, next);
      if (error) (errors ??= new Map()).set(id, error);
      if (listeners.size === 1) refresh(undefined, true);
      return () => {
        errors?.delete(id);
        if (listeners?.delete(id) && !listeners.size) {
          last = undefined;
          errors = undefined;
          connected?.forEach((entry) => entry.off());
          connected = undefined;
          listeners = undefined;
        }
      };
    },
  };
}
