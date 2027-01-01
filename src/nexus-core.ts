import { instrument, markProduction } from "./inspector";
import { stateError } from "./errors";
import { setupComputed } from "./computed";
import type {
  ComputedOptions,
  DepsOptions,
  ComputedValues,
  ComputedHandles,
  StoreDependencies,
  Definitions,
} from "./computed";
import type {
  Setter,
  Getter,
  SetContext,
  UpdateContext,
  RecordAny,
  Nexus,
  NexusOptions,
  Middleware,
  Observer,
  Dependencies,
  ActsCreate,
  ActsPart,
} from "./types/core";

/** Normalize the `set` context: a bare string becomes `{ source }`. */
function normalizeContext(context?: SetContext): UpdateContext | undefined {
  if (context === undefined) return undefined;
  return typeof context === "string" ? { source: context } : context;
}

/**
 * Type-preserving deep copy for the initial snapshot, so state never shares
 * nested references with the caller's object or with `reset`'s pristine copy.
 * Falls back to a shallow copy on engines without `structuredClone`, or for
 * non-cloneable values (functions, DOM nodes, …).
 */
function snapshot<T>(value: T): T {
  try {
    if (typeof structuredClone === "function") return structuredClone(value);
  } catch {
    /* non-cloneable — fall back to a shallow copy */
  }
  if (Array.isArray(value)) return value.slice() as unknown as T;
  if (value && typeof value === "object") return { ...value };
  return value;
}

/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***createNexus***:
 * creates a framework-agnostic nexus store.
 * @description
 * `createNexus` owns state, actions, middleware and key-level subscriptions
 * without depending on React. State and actions are inferred from the config.
 * To inspect notifications and subscriptions, use the development ESM
 * build and choose Connect & reload in Nexus DevTools before store creation.
 * Default ESM and CommonJS builds support detection only.
 * @param options initial state, optional action and computed slices, and named store dependencies.
 * @param options.computed pure synchronous formulas receiving state, sibling values and dependency values.
 * @param options.deps stores exposed by name to formulas and actions.
 * @returns a `Nexus` instance with `get`, `set`, `reset`, `subscribe`,
 * `middleware`, `acts` and, when declared, read-only `computed` handles.
 * @example
 * ```ts
 * import { createNexus } from "nexus-state";
 *
 * const nexus = createNexus({
 *   state: { count: 0 },
 *   acts: (get, set) => ({
 *     increment() {
 *       set({ count: get("count") + 1 }, "manual");
 *     },
 *   }),
 * });
 *
 * nexus.acts.increment();
 * nexus.get("count"); // number
 * ```
 */
function createNexus<
  S extends RecordAny,
  C extends Definitions<S, R>,
  R extends StoreDependencies = never,
  A extends RecordAny = {},
>(
  options: ComputedOptions<S, C, R, A>
): Nexus<S, A> & { readonly computed: ComputedHandles<ComputedValues<C>> };
/** Read named stores through the fourth action factory argument or `this.deps` in methods. */
function createNexus<S extends RecordAny, R extends StoreDependencies, A extends RecordAny = {}>(
  options: DepsOptions<S, R, A>
): Nexus<S, A>;
function createNexus<S extends RecordAny, A extends RecordAny>(options: {
  state: S;
  deps?: never;
  computed?: never;
  acts: ActsCreate<S, A>;
}): Nexus<S, A>;
function createNexus<S extends RecordAny, A extends RecordAny>(options: {
  state: S;
  deps?: never;
  computed?: never;
  acts: ActsPart<S, A> | ActsPart<S, A>[];
}): Nexus<S, A>;
function createNexus<S extends RecordAny>(options: {
  state: S;
  deps?: never;
  computed?: never;
}): Nexus<S, Record<string, never>>;
// Keep the full set of options visible to Parameters<> and overload diagnostics.
function createNexus<
  S extends RecordAny = RecordAny,
  A extends RecordAny = Record<string, never>,
  R extends StoreDependencies = never,
  C extends Definitions<S, R> = never,
>(
  options: (NexusOptions<S, A> & { deps?: never; computed?: never })
    | ComputedOptions<S, C, R, A>
    | DepsOptions<S, R, A>
): Nexus<S, A> & ([C] extends [never] ? {} : { readonly computed: ComputedHandles<ComputedValues<C>> });
function createNexus<
  S extends RecordAny = RecordAny,
  A extends RecordAny = Record<string, never>,
>(input: unknown): Nexus<S, A> {
  const options = input as NexusOptions<S, A> & {
    computed?: Definitions<S, StoreDependencies>;
    deps?: StoreDependencies;
  };

  const { state: initialState, acts: actionsCreator } = options;

  // Independent deep copies: the pristine snapshot for `reset`, and the live
  // state — neither shares nested references with the caller's object.
  const frozenInitial = snapshot(initialState);
  let state: S = snapshot(initialState);

  const listeners = new Map<keyof S | "*", Set<Observer<S>>>();
  const localMiddleware: Middleware<S>[] = [];

  // --- internal action batching ---
  let batchDepth = 0;
  const pendingKeys = new Set<keyof S>();
  let pendingContext: UpdateContext | undefined;
  // Name of the entry-point action currently running — used to auto-tag the
  // `source` of updates made inside an action when no explicit context is given.
  let currentActionName: string | undefined;

  let notify: (keys: (keyof S)[] | "*", context?: UpdateContext, action?: string) => void = (keys, context) => {
    // Collect callbacks first so an observer subscribed under several keys
    // is invoked exactly once per update, not once per matching key.
    const callbacks = new Set<Observer<S>>();

    if (keys === "*") {
      listeners.forEach((set) => set.forEach((cb) => callbacks.add(cb)));
    } else {
      keys.forEach((key) =>
        listeners.get(key)?.forEach((cb) => callbacks.add(cb))
      );
      listeners.get("*")?.forEach((cb) => callbacks.add(cb));
    }

    callbacks.forEach((cb) => cb(state, context));
  };

  function get(): S;
  function get<K extends keyof S>(key: K): S[K];
  function get<K extends keyof S>(key?: K): S | S[K] {
    return key !== undefined ? state[key] : state;
  }

  // Batching: one `set` with several keys notifies subscribers once — that is
  // the primary way to batch. Actions add automatic batching on top (see the
  // acts wrapper below) for the synchronous `set` calls made inside them.
  const set: Setter<S> = (update, context) => {
    const prevState = state;
    const explicitContext = normalizeContext(context);
    // What observers actually see: an explicit context wins, otherwise the name
    // of the action currently running. Middleware is handed the same value, so
    // a middleware and a subscriber never disagree about where an update came
    // from. Only `pendingContext` below keeps the explicit one, so an action's
    // name can't overwrite a source the caller set on purpose.
    const effectiveContext =
      explicitContext ??
      (currentActionName ? { source: currentActionName } : undefined);

    const nextPartial =
      typeof update === "function" ? update(prevState) : update;

    let nextState = { ...state, ...nextPartial };

    // --- run through middleware (may replace the next state) ---
    for (const middleware of localMiddleware) {
      const result = middleware(prevState, nextState, effectiveContext);
      if (result !== undefined) nextState = result as S;
    }

    // --- compute changed keys ---
    const changedKeys: (keyof S)[] = [];
    for (const key in nextState) {
      if (Object.prototype.hasOwnProperty.call(nextState, key)) {
        if (derived && key in derived) throw stateError("READ_ONLY_COMPUTED", `Read-only computed field "${key}". Update its inputs instead.`);
        if (prevState[key] !== nextState[key]) changedKeys.push(key as keyof S);
      }
    }

    if (!changedKeys.length) return;

    state = nextState;

    if (batchDepth > 0) {
      changedKeys.forEach((key) => pendingKeys.add(key));
      if (explicitContext) pendingContext = explicitContext;
      return;
    }

    notify(changedKeys, effectiveContext);
  };

  function flushBatch() {
    if (batchDepth !== 0 || !pendingKeys.size) return;

    const keys: (keyof S)[] = [];
    pendingKeys.forEach((key) => keys.push(key));
    // An explicit `set` context wins; otherwise fall back to the action name, so
    // subscribers can identify the action that triggered the update.
    const context =
      pendingContext ??
      (currentActionName ? { source: currentActionName } : undefined);
    pendingKeys.clear();
    pendingContext = undefined;
    if (typeof instrument === "function") notify(keys, context, currentActionName);
    else notify(keys, context);
  }

  // Runs an action inside a batch and records its name so nested `set` calls can
  // inherit it as their `source`. Only the outermost (entry-point) action names
  // the batch; nested `this.other()` calls don't override it.
  function runInAction<T>(name: string, fn: () => T): T {
    if (batchDepth === 0) currentActionName = name;
    batchDepth++;
    try {
      return fn();
    } finally {
      batchDepth--;
      if (batchDepth === 0) {
        try {
          flushBatch();
        } finally {
          currentActionName = undefined;
        }
      }
    }
  }

  function reset(...keys: (keyof S)[]) {
    // Route resets through `set` so middleware and subscribers observe them
    // with a `"reset"` source instead of being bypassed.
    // Clone from the pristine snapshot each time, so the restored values don't
    // share references with `frozenInitial` (a later in-place mutation of the
    // reset state can't corrupt future resets).
    if (keys.length === 0) {
      set(snapshot(frozenInitial) as Partial<S>, "reset");
      return;
    }

    const nextPartial = {} as Partial<S>;
    for (const key of keys) {
      if (key in frozenInitial) nextPartial[key] = snapshot(frozenInitial[key]);
    }
    set(nextPartial, "reset");
  }

  const subscribe: Nexus<S, A>["subscribe"] = (
    observer,
    dependencies = ["*"] as Dependencies<S>
  ) => {
    if (dependencies.length === 0) return () => {};

    if (dependencies[0] === "*") {
      if (!listeners.has("*")) listeners.set("*", new Set());
      listeners.get("*")!.add(observer);
      return () => {
        listeners.get("*")?.delete(observer);
      };
    }

    dependencies.forEach((key) => {
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key)!.add(observer);
    });

    return () => {
      dependencies.forEach((key) => listeners.get(key)?.delete(observer));
    };
  };

  const middleware: Nexus<S, A>["middleware"] = (fn) => {
    localMiddleware.push(fn);
    return () => {
      const index = localMiddleware.indexOf(fn);
      if (index !== -1) localMiddleware.splice(index, 1);
    };
  };

  const setup = options.computed || options.deps
    ? setupComputed({ get, subscribe }, options.computed ?? {}, options.deps)
    : undefined;
  const derived = options.computed ? setup?.handles : undefined;

  markProduction?.();
  if (instrument) instrument<S, Observer<S>>(get, listeners, notify, fn => { notify = fn; }, derived);

  // --- assemble acts ---
  const acts = {} as A;
  if (options.deps) Object.defineProperty(acts, "deps", { value: setup!.deps });

  const runFactory = (
    factory: (this: A, get: Getter<S>, set: Setter<S>, computed?: typeof derived, deps?: RecordAny) => unknown
  ) => {
    const partial = setup
      ? factory.call(acts, get, set, setup.handles, setup.deps)
      : factory.call(acts, get, set);
    if (partial && typeof partial === "object") {
      if (options.deps && Object.prototype.hasOwnProperty.call(partial, "deps")) {
        throw stateError("RESERVED_ACTION", 'Rename the action "deps". This name is reserved when the store declares deps.', TypeError);
      }
      Object.assign(acts, partial);
    }
  };

  if (Array.isArray(actionsCreator)) {
    actionsCreator.forEach((factory) => runFactory(factory));
  } else if (typeof actionsCreator === "function") {
    runFactory(actionsCreator);
  }

  // Bind every action to the final acts object so cross-action `this` calls
  // work even when actions are destructured. Each action is internally batched,
  // so the synchronous `set` calls it makes notify subscribers once (and inherit
  // the action name as their `source`). Calls made after an `await` run as
  // separate updates (the batch already flushed).
  for (const key of Object.keys(acts)) {
    const val = (acts as RecordAny)[key];
    if (typeof val === "function") {
      (acts as RecordAny)[key] = (...args: unknown[]) =>
        runInAction(key, () => val.apply(acts, args));
    }
  }

  return {
    get,
    set,
    reset,
    subscribe,
    middleware,
    acts,
    ...(derived ? { computed: derived } : {}),
  };
}

export default createNexus;
