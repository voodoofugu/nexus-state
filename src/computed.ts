import { observedComputed } from "./inspector";
import { stateError } from "./errors";
import { track } from "./track";
import type {
  Dependencies,
  Getter,
  Nexus,
  Observer,
  RecordAny,
  Setter,
  UpdateContext,
} from "./types/core";

type Source<S extends RecordAny> = Pick<Nexus<S, never>, "get" | "subscribe">;
export type StoreDependencies = Record<string, Source<RecordAny>>;
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***ComputedHandle***:
 * lazy, read-only field shared by all subscribers in one store.
 * @description
 * Nexus DevTools can count direct subscriptions without running the
 * formula or reading its cached result.
 */
export type ComputedHandle<T> = {
  /** Read the current result. Calculation errors propagate to the caller. */
  readonly get: () => T;
  /**
   * Observe changes without emitting the initial value.
   * @param next receives the result and update context when the result changes
   * according to `Object.is` or the calculation recovers from an error.
   * @param error receives calculation failures and the update context.
   * @returns a function that stops this subscription.
   */
  readonly subscribe: (next: Observer<T>, error?: Observer<unknown>) => () => void;
};
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***ComputedHandles***:
 * read-only handles keyed by computed field name.
 */
export type ComputedHandles<D> = { readonly [K in keyof D]: ComputedHandle<D[K]> };
type Values<R> = [R] extends [never] ? {} : {
  readonly [K in keyof R]: R[K] extends {
    get: Getter<infer S>;
    computed: ComputedHandles<infer D>;
  }
    ? Readonly<S & D>
    : R[K] extends { get: Getter<infer S> }
      ? Readonly<S>
      : never;
};
type Context<S, D, R> = {
  readonly state: Readonly<S>;
  readonly computed: Readonly<D>;
  readonly deps: Values<R>;
};
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***Computed***:
 * typed formulas for a group of computed fields.
 * @description
 * Use `Computed<State, Results, typeof deps>` to type sibling reads in arrow
 * functions and methods. Omit the third type when there are no named stores.
 */
export type Computed<S, D, R extends StoreDependencies = {}> = {
  [K in keyof D]: (
    this: Context<S, D, R>,
    state: Readonly<S>,
    computed: Readonly<D>,
    deps: Values<R>
  ) => D[K];
};
type Results<C> = { [K in keyof C]: C[K] extends (...args: never[]) => infer V ? V : never };
type UnionToIntersection<U> = (U extends unknown ? (x: U) => void : never) extends (
  x: infer I
) => void
  ? I
  : never;
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***ComputedValues***:
 * result types inferred from one group or an array of computed groups.
 */
export type ComputedValues<C> = Results<
  C extends readonly unknown[] ? UnionToIntersection<C[number]> : C
>;
type Definition<S, R> = Record<
  string,
  (state: Readonly<S>, values: never, deps: Values<R>) => unknown
>;
export type Definitions<S, R> = Definition<S, R> | readonly Definition<S, R>[];
type ReservedActions<R> = [R] extends [never] ? {} : {
  /** nexus-state reserves this name for the dependency views. */
  deps?: { readonly "[nexus-state] Action name deps is reserved when the store declares deps": never };
};
type ActionContext<A, R> = A & ([R] extends [never] ? {} : { readonly deps: Values<R> });
type Factory<S, A, D, R, Output> = (
  this: ActionContext<A, R>,
  get: Getter<S>,
  set: Setter<S>,
  computed: ComputedHandles<D>,
  deps: Values<R>
) => Output & ReservedActions<R> & ThisType<ActionContext<A, R>>;
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***ComputedAction***:
 * action slice factory receiving `get`, `set`, computed handles and named dependency values.
 */
export type ComputedAction<S, A, D, R = never> = Factory<S, A, D, R, Partial<A>>;
type Actions<S, A, D, R> =
  | ((get: Getter<S>, set: Setter<S>, computed: ComputedHandles<D>, deps: Values<R>) => A & ReservedActions<R> & ThisType<ActionContext<A, R>>)
  | readonly ComputedAction<S, A, D, R>[];
export type DepsOptions<S, R, A> = {
  state: S;
  deps: R;
  computed?: never;
  acts?: Actions<S, A, {}, R>;
};
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***ComputedOptions***:
 * store configuration with computed fields and optional named stores.
 */
export type ComputedOptions<S, C, R, A> = {
  state: S;
  /** Expose raw and computed values from named stores to formulas and actions. */
  deps?: R;
  /** Define lazy, read-only fields that track synchronous reads and cache results per store. */
  computed: C &
    Partial<Record<Extract<keyof ComputedValues<C>, keyof S>, never>> &
    ThisType<Context<S, ComputedValues<C>, R>>;
  acts?: Actions<S, A, ComputedValues<C>, R>;
};

/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***createComputed***:
 * creates a reusable group of computed fields.
 * @description
 * Pass one group to `computed` or combine groups in an array when creating
 * the store. Each store maintains its own cache.
 * @param state sample used only to infer state types for methods.
 * @param methods formulas that can read `this.state` and `this.computed`.
 * @returns definitions for the `computed` option of a store.
 * @example
 * ```ts
 * import { createComputed, createNexus } from "nexus-state";
 *
 * const state = { price: 10, quantity: 2 };
 * const prices = createComputed(state, {
 *   total() { return this.state.price * this.state.quantity; },
 * });
 * const cart = createNexus({ state, computed: prices });
 * cart.computed.total.get(); // 20
 * ```
 */
export function createComputed<S extends RecordAny, C>(
  state: S,
  methods: C & ThisType<Context<S, Results<C>, {}>>
): Computed<S, Results<C>>;
/**
 * Define a slice with explicit state and result types, including cross-slice reads.
 * @param definitions formulas receiving state, sibling values and named dependencies.
 * @returns the same definitions for use alone or in a computed array.
 */
export function createComputed<S, D, R extends StoreDependencies = {}>(
  definitions: Computed<S, D, R>
): Computed<S, D, R>;
export function createComputed(first: unknown, second?: unknown) {
  return second ?? first;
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

function computed<S extends RecordAny, T>(
  source: Source<S>,
  project: (state: Readonly<S>) => T,
  field?: string
) {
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
        else if (entry.keys[0] !== "*" && !entry.keys.includes(String(key)))
          entry.keys.push(String(key));
      }
    }
    children?.forEach((_, child) => child.collect(graph, seen));
  }
  function read(): T {
    if (evaluating) throw stateError("COMPUTED_CYCLE", `Computed cycle at "${field}".`);
    if (checked === traversal) return value;
    if (failure?.traversal === traversal) throw failure.error;
    failure = undefined;
    const state = source.get();
    const parent = record;
    evaluating = true;
    try {
      let valid =
        enumerated?.has(state) ||
        inputs?.every((input, i) => Object.is(input, state[keys[i]!]));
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
        const result = track(state, (proxy) => {
          const output = project(proxy);
          if ((output as unknown) !== proxy) return output;
          // Returning the entire state depends on all fields.
          Object.keys(proxy);
          return state as unknown as T;
        });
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
  let revision = 0;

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
      console.error(`[nexus-state] Observer of "${field}" failed`, error);
    }
  }
  function refresh(ctx?: UpdateContext, initial = false) {
    try {
      const result = get();
      connect();
      const changed = failed || !Object.is(last, result);
      failed = false;
      last = result;
      if (changed && !initial) {
        const version = ++revision;
        for (const [id, fn] of Array.from(listeners!)) {
          // A listener can issue another write or unsubscribe a peer.
          if (revision !== version) break;
          if (listeners?.has(id)) deliver(fn, result, ctx);
        }
      }
    } catch (error) {
      revision++;
      failed = true;
      connect();
      if ((errors?.size ?? 0) < listeners!.size) console.error(`[nexus-state] Computed field "${field}" failed`, error);
      if (errors) Array.from(errors.values()).forEach((fn) => deliver(fn, error, ctx));
    }
  }
  function update(_: unknown, ctx?: UpdateContext) {
    if (listeners?.size) refresh(ctx);
  }
  if (observedComputed) observedComputed.set(get, () => listeners?.size ?? 0);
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

function dependencyViews(stores: StoreDependencies) {
  const result: RecordAny = Object.create(null);
  for (const name of Object.keys(stores)) {
    const store = stores[name] as Source<RecordAny> & {
      computed?: ComputedHandles<RecordAny>;
    };
    const view: RecordAny = Object.create(null);
    for (const key of Object.keys(store.get())) {
      let handle: ComputedHandle<unknown> | undefined;
      Object.defineProperty(view, key, {
        enumerable: true,
        get: () => (handle ??= computed(store, (s) => s[key])).get(),
      });
    }
    for (const key of Object.keys(store.computed ?? {})) {
      Object.defineProperty(view, key, {
        enumerable: true,
        get: () => store.computed![key].get(),
      });
    }
    result[name] = view;
  }
  return result;
}

export function setupComputed<S extends RecordAny>(
  source: Source<S>,
  definitions: Definitions<S, StoreDependencies>,
  stores?: StoreDependencies
) {
  const handles: Record<string, ComputedHandle<unknown>> = Object.create(null);
  const values: RecordAny = Object.create(null);
  const deps = dependencyViews(stores ?? {});
  const slices = Array.isArray(definitions) ? definitions : [definitions];
  for (const slice of slices) {
    for (const key of Object.keys(slice)) {
      if (key === "*" || key in handles || key in source.get())
        throw stateError("COMPUTED_CONFLICT", `Conflicting computed field "${key}". Use a unique name outside state.`);
      const project = slice[key];
      if (typeof project !== "function")
        throw stateError("INVALID_COMPUTED", `Expected a function for computed field "${key}".`, TypeError);
      Object.defineProperty(handles, key, {
        enumerable: true,
        configurable: true,
        get() {
          const handle = Object.freeze(
            computed(source, (state) =>
              project.call(
                { state, computed: values, deps },
                state,
                values,
                deps
              ), key
            )
          );
          Object.defineProperty(handles, key, {
            value: handle,
            enumerable: true,
            configurable: false,
          });
          return handle;
        },
      });
      Object.defineProperty(values, key, { enumerable: true, get: () => handles[key].get() });
    }
  }
  return { handles, deps };
}
