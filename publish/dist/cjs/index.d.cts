/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***RecordAny***:
 * internal object shape used by generic nexus state and acts constraints.
 * @description
 * Public APIs infer concrete state and action types from your config. Use
 * `RecordAny` only when you need to write helper types that accept any
 * object-shaped nexus state or acts object.
 * @example
 * ```ts
 * function logState<S extends RecordAny>(state: S) {
 *   console.log(state);
 * }
 * ```
 */
type RecordAny = Record<string, any>;
type KnownSource = "manual" | "storage" | "server" | "external" | "reset";
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***Source***:
 * update source label carried by `set`, `middleware` and subscribers.
 * @description
 * Known sources are autocompleted (`"manual"`, `"storage"`, `"server"`,
 * `"external"`, `"reset"`), but any custom string is allowed.
 * @example
 * ```ts
 * nexus.set({ user }, "server");
 * nexus.set({ count: 0 }, { source: "reset" });
 * ```
 */
type Source$1 = KnownSource | (string & {});
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***UpdateContext***:
 * trace metadata describing where a state update came from.
 * @description
 * The same context is passed through middleware and subscribers, so persistence,
 * sync and analytics can distinguish a user update from hydration,
 * server data or a reset.
 * @example
 * ```ts
 * nexus.set(
 *   { profile },
 *   { source: "server", meta: { requestId: "abc" } },
 * );
 * ```
 */
type UpdateContext = {
    source: Source$1;
    meta?: RecordAny;
};
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***SetContext***:
 * context accepted by `set`.
 * @description
 * Pass either a full `UpdateContext` object or a string shortcut equivalent to
 * `{ source: "your-source" }`.
 * @example
 * ```ts
 * set({ count: 1 }, "manual");
 * set({ count: 1 }, { source: "manual", meta: { button: "plus" } });
 * ```
 */
type SetContext = Source$1 | UpdateContext;
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***Setter***:
 * updates the state with a partial object or functional updater.
 * @param update partial object or function with access to the full current state.
 * @param context optional string or context object with `source` and optional `meta`.
 * @example
 * ```ts
 * // Direct state update
 * set({ key: newValue });
 * set({ key: newValue, anotherKey: newValue }); // multiple
 *
 * // Functional state update
 * set((state) => ({ key: state.key + 1 }));
 *
 * // With context for `middleware` and subscribers
 * set({ key: newValue }, { source: "server", meta: { requestId } });
 *
 * // Shortcut equivalent to { source: "server" }
 * set({ key: newValue }, "server");
 * ```
 */
type Setter<S> = (update: Partial<S> | ((state: S) => Partial<S>), context?: SetContext) => void;
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***Getter***:
 * reads the whole state or one typed state key.
 * @description
 * `get()` returns the complete state object. `get("key")` returns the value for
 * that key with its exact inferred type.
 * @example
 * ```ts
 * const state = get();
 * const count = get("count");
 * ```
 */
type Getter<S> = {
    (): S;
    <K extends keyof S>(key: K): S[K];
};
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***Middleware***:
 * intercepts every state update before subscribers are notified.
 * @param prevState state before the update.
 * @param nextState state after applying the original partial update.
 * @param context optional update context passed to `set`.
 * @returns a replacement state to override the update, or `void` to keep `nextState`.
 * @example
 * ```ts
 * const stop = nexus.middleware((prev, next, context) => {
 *   if (context?.source === "server") return next;
 *   return { ...next, updatedAt: Date.now() };
 * });
 * ```
 */
type Middleware<S> = (prevState: S, nextState: S, context?: UpdateContext) => S | void;
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***Observer***:
 * subscriber callback called after a relevant state update.
 * @param state latest complete state.
 * @param context optional update context passed to `set`.
 * @example
 * ```ts
 * const stop = nexus.subscribe((state, context) => {
 *   console.log(state.count, context?.source);
 * }, ["count"]);
 * ```
 */
type Observer<S> = (state: S, context?: UpdateContext) => void;
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***Dependencies***:
 * state keys watched by `nexus.subscribe`.
 * @description
 * Pass a list of state keys or `["*"]` to watch every key.
 * React's `useSelector` tracks reads automatically.
 * @example
 * ```ts
 * nexus.subscribe(observer, ["count", "name"]); // specific keys
 * nexus.subscribe(observer, ["*"]); // watch every key
 * ```
 */
type Dependencies<S> = ["*"] | (keyof S)[];
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***EqualityFn***:
 * compares the previous and next result of a `useSelector` selector.
 * @description
 * Returns `true` to keep the previous value (skip the re-render). Defaults to
 * `Object.is` semantics. Pass `"shallow"` instead of a function for built-in
 * one-level object/array equality, or your own function for anything else.
 * @example
 * ```ts
 * const isEqual: EqualityFn<number[]> = (a, b) =>
 *   a.length === b.length && a.every((v, i) => v === b[i]);
 * ```
 */
type EqualityFn<T> = (a: T, b: T) => boolean;
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***ActsCreate***:
 * function that creates the action object for a nexus.
 * @description
 * The actions type `A` is inferred from the object returned by this function.
 * Use `get` to read state and `set` to update it.
 * @example
 * ```ts
 * const acts: ActsCreate<State, Actions> = (get, set) => ({
 *   increment() {
 *     set({ count: get("count") + 1 });
 *   },
 * });
 * ```
 */
type ActsCreate<S, A> = (get: Getter<S>, set: Setter<S>) => A;
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***ActsPart***:
 * action slice produced by `createActs`.
 * @description
 * `this` is typed as the complete acts object, so actions from one slice can
 * call actions from another slice without optional chaining.
 * @example
 * ```ts
 * const counterActs = createActs<State, Actions>(function (get, set) {
 *   return {
 *     increment() {
 *       set({ count: get("count") + 1 });
 *       this.logCount();
 *     },
 *     logCount() {
 *       console.log(get("count"));
 *     },
 *   };
 * });
 * ```
 */
type ActsPart<S, A> = (this: A, get: Getter<S>, set: Setter<S>) => Partial<A>;
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***ActsCreateUnion***:
 * accepted `acts` forms for `createNexus` and `createReactNexus`.
 * @description
 * Pass one action creator function for a compact store, one `createActs` slice,
 * or an array of `createActs` slices for code splitting.
 * @example
 * ```ts
 * createNexus({ state, acts: (get, set) => ({ increment() {} }) });
 * createNexus({ state, acts: counterActs });
 * createNexus({ state, acts: [counterActs, userActs] });
 * ```
 */
type ActsCreateUnion<S, A> = ActsCreate<S, A> | ActsPart<S, A> | ActsPart<S, A>[];
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***NexusOptions***:
 * Base store configuration for state and actions. Use `ComputedOptions` for stores with calculated fields.
 * @property state initial state object used by the store and by `reset`.
 * @property acts optional action creator, action slice or array of action slices.
 * @example
 * ```ts
 * const nexus = createNexus({
 *   state: { count: 0 },
 *   acts: (get, set) => ({
 *     increment() {
 *       set({ count: get("count") + 1 });
 *     },
 *   }),
 * });
 * ```
 */
type NexusOptions<S, A> = {
    state: S;
    acts?: ActsCreateUnion<S, A>;
};
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***Nexus***:
 * framework-agnostic nexus store instance.
 * @description
 * A nexus owns state, actions, middleware and subscriptions. It has no React
 * dependency and can be used in plain JavaScript, TypeScript, services or tests.
 * @example
 * ```ts
 * const nexus = createNexus({
 *   state: { count: 0 },
 * });
 *
 * nexus.set({ count: 1 });
 * nexus.get("count"); // number
 * ```
 */
interface Nexus<S, A = Record<string, never>> {
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***get***:
     * reads the whole state or one typed state key.
     * @example
     * ```ts
     * const state = nexus.get();
     * const count = nexus.get("count");
     * ```
     */
    get: Getter<S>;
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***set***:
     * updates the state with a partial object or functional updater.
     * @description
     * A single `set` call notifies subscribers once, even when several keys
     * change — this is the primary way to batch. `set` calls made synchronously
     * inside an action are also batched into a single notification; calls made
     * after an `await` run as separate updates.
     * @param update partial object or function with access to all state.
     * @param context optional string or context object with `source` and optional `meta`.
     * @example
     * ```ts
     * nexus.set({ count: 1 });
     * nexus.set((state) => ({ count: state.count + 1 }), "manual");
     * nexus.set({ user }, { source: "server", meta: { requestId } });
     * ```
     */
    set: Setter<S>;
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***reset***:
     * restores all state or selected keys to their initial values.
     * @description
     * Reset updates are routed through `set` with source `"reset"`, so middleware
     * and subscribers observe them like normal updates.
     * @param keys optional state keys to reset. Omit keys to reset everything.
     * @example
     * ```ts
     * nexus.reset();
     * nexus.reset("count", "name");
     * ```
     */
    reset(...keys: (keyof S)[]): void;
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***subscribe***:
     * listens to all updates or only selected state keys.
     * @param observer callback called with latest state and optional update context.
     * @param dependencies keys to watch (required, so the subscription is always explicit). Pass `["*"]` to watch every key.
     * @returns unsubscribe function.
     * @example
     * ```ts
     * const stop = nexus.subscribe((state, context) => {
     *   console.log(state.count, context?.source);
     * }, ["count"]);
     *
     * stop();
     * ```
     */
    subscribe(observer: Observer<S>, dependencies: Dependencies<S>): () => void;
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***middleware***:
     * adds an update interceptor for this nexus.
     * @description
     * Middleware runs before state is committed and before subscribers are
     * notified. Return a replacement state to override the update.
     * @param fn middleware callback.
     * @returns function that removes this middleware.
     * @example
     * ```ts
     * const stop = nexus.middleware((prev, next, context) => {
     *   if (context?.source === "storage") return next;
     *   return { ...next, touched: true };
     * });
     * ```
     */
    middleware(fn: Middleware<S>): () => void;
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***acts***:
     * action object created from the `acts` option.
     * @description
     * Actions are bound to the final acts object, so destructured methods and
     * cross-action `this.someAction()` calls keep working. Synchronous writes
     * share a batch and inherit the outer action's name by default.
     * Writes after `await` run independently.
     * @example
     * ```ts
     * nexus.acts.increment();
     * const { increment } = nexus.acts;
     * increment();
     * ```
     */
    acts: A;
}

type Source<S extends RecordAny> = Pick<Nexus<S, never>, "get" | "subscribe">;
type StoreDependencies = Record<string, Source<RecordAny>>;
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***ComputedHandle***:
 * lazy, read-only field shared by all subscribers in one store.
 * @description
 * Nexus DevTools can count direct subscriptions without running the
 * formula or reading its cached result.
 */
type ComputedHandle<T> = {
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
type ComputedHandles<D> = {
    readonly [K in keyof D]: ComputedHandle<D[K]>;
};
type Values<R> = [R] extends [never] ? {} : {
    readonly [K in keyof R]: R[K] extends {
        get: Getter<infer S>;
        computed: ComputedHandles<infer D>;
    } ? Readonly<S & D> : R[K] extends {
        get: Getter<infer S>;
    } ? Readonly<S> : never;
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
type Computed<S, D, R extends StoreDependencies = {}> = {
    [K in keyof D]: (this: Context<S, D, R>, state: Readonly<S>, computed: Readonly<D>, deps: Values<R>) => D[K];
};
type Results<C> = {
    [K in keyof C]: C[K] extends (...args: never[]) => infer V ? V : never;
};
type UnionToIntersection<U> = (U extends unknown ? (x: U) => void : never) extends (x: infer I) => void ? I : never;
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***ComputedValues***:
 * result types inferred from one group or an array of computed groups.
 */
type ComputedValues<C> = Results<C extends readonly unknown[] ? UnionToIntersection<C[number]> : C>;
type Definition<S, R> = Record<string, (state: Readonly<S>, values: never, deps: Values<R>) => unknown>;
type Definitions<S, R> = Definition<S, R> | readonly Definition<S, R>[];
type ReservedActions<R> = [R] extends [never] ? {} : {
    /** nexus-state reserves this name for the dependency views. */
    deps?: {
        readonly "[nexus-state] Action name deps is reserved when the store declares deps": never;
    };
};
type ActionContext<A, R> = A & ([R] extends [never] ? {} : {
    readonly deps: Values<R>;
});
type Factory<S, A, D, R, Output> = (this: ActionContext<A, R>, get: Getter<S>, set: Setter<S>, computed: ComputedHandles<D>, deps: Values<R>) => Output & ReservedActions<R> & ThisType<ActionContext<A, R>>;
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***ComputedAction***:
 * action slice factory receiving `get`, `set`, computed handles and named dependency values.
 */
type ComputedAction<S, A, D, R = never> = Factory<S, A, D, R, Partial<A>>;
type Actions<S, A, D, R> = ((get: Getter<S>, set: Setter<S>, computed: ComputedHandles<D>, deps: Values<R>) => A & ReservedActions<R> & ThisType<ActionContext<A, R>>) | readonly ComputedAction<S, A, D, R>[];
type DepsOptions<S, R, A> = {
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
type ComputedOptions<S, C, R, A> = {
    state: S;
    /** Expose raw and computed values from named stores to formulas and actions. */
    deps?: R;
    /** Define lazy, read-only fields that track synchronous reads and cache results per store. */
    computed: C & Partial<Record<Extract<keyof ComputedValues<C>, keyof S>, never>> & ThisType<Context<S, ComputedValues<C>, R>>;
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
declare function createComputed<S extends RecordAny, C>(state: S, methods: C & ThisType<Context<S, Results<C>, {}>>): Computed<S, Results<C>>;
/**
 * Define a slice with explicit state and result types, including cross-slice reads.
 * @param definitions formulas receiving state, sibling values and named dependencies.
 * @returns the same definitions for use alone or in a computed array.
 */
declare function createComputed<S, D, R extends StoreDependencies = {}>(definitions: Computed<S, D, R>): Computed<S, D, R>;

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
declare function createNexus<S extends RecordAny, C extends Definitions<S, R>, R extends StoreDependencies = never, A extends RecordAny = {}>(options: ComputedOptions<S, C, R, A>): Nexus<S, A> & {
    readonly computed: ComputedHandles<ComputedValues<C>>;
};
/** Read named stores through the fourth action factory argument or `this.deps` in methods. */
declare function createNexus<S extends RecordAny, R extends StoreDependencies, A extends RecordAny = {}>(options: DepsOptions<S, R, A>): Nexus<S, A>;
declare function createNexus<S extends RecordAny, A extends RecordAny>(options: {
    state: S;
    deps?: never;
    computed?: never;
    acts: ActsCreate<S, A>;
}): Nexus<S, A>;
declare function createNexus<S extends RecordAny, A extends RecordAny>(options: {
    state: S;
    deps?: never;
    computed?: never;
    acts: ActsPart<S, A> | ActsPart<S, A>[];
}): Nexus<S, A>;
declare function createNexus<S extends RecordAny>(options: {
    state: S;
    deps?: never;
    computed?: never;
}): Nexus<S, Record<string, never>>;
declare function createNexus<S extends RecordAny = RecordAny, A extends RecordAny = Record<string, never>, R extends StoreDependencies = never, C extends Definitions<S, R> = never>(options: (NexusOptions<S, A> & {
    deps?: never;
    computed?: never;
}) | ComputedOptions<S, C, R, A> | DepsOptions<S, R, A>): Nexus<S, A> & ([C] extends [never] ? {} : {
    readonly computed: ComputedHandles<ComputedValues<C>>;
});

/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***createActs***:
 * creates a reusable action slice for `createNexus` or `createReactNexus`.
 * @description
 * Use `createActs` to split actions across files. Inside each slice, `this` is
 * typed as the complete acts object, so actions can call other actions from the
 * same or another slice.
 * @param create slice factory receiving `get`, `set`, then computed handles and named deps when configured.
 * @returns an action slice accepted by `acts: slice` or `acts: [sliceA, sliceB]`.
 * @example
 * ```ts
 * import { createActs, createNexus } from "nexus-state";
 *
 * type State = { count: number };
 * type Actions = {
 *   increment(): void;
 *   logCount(): void;
 * };
 *
 * const counterActs = createActs<State, Actions>(function (get, set) {
 *   return {
 *     increment() {
 *       set({ count: get("count") + 1 });
 *       this.logCount();
 *     },
 *     logCount() {
 *       console.log(get("count"));
 *     },
 *   };
 * });
 *
 * const nexus = createNexus<State, Actions>({
 *   state: { count: 0 },
 *   acts: counterActs,
 * });
 * ```
 */
declare function createActs<S extends RecordAny, A extends RecordAny = RecordAny>(create: (this: A, get: Getter<S>, set: Setter<S>) => Partial<A> & ThisType<A>): ActsPart<S, A>;
/** Read computed handles via the third argument and live dependency values via the fourth. */
declare function createActs<S extends RecordAny, A extends RecordAny, D extends RecordAny, R extends RecordAny = never>(create: ComputedAction<S, A, D, R>): ComputedAction<S, A, D, R>;

/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***PersistStorage***:
 * minimal synchronous storage contract used by `persist`.
 * @description
 * `localStorage` and `sessionStorage` satisfy this interface. Custom storage is
 * useful for tests, memory adapters, encrypted storage or platform-specific
 * persistence.
 * @example
 * ```ts
 * const cache: Record<string, string> = {};
 *
 * const memoryStorage: PersistStorage = {
 *   getItem: (key) => cache[key] ?? null,
 *   setItem: (key, value) => {
 *     cache[key] = value;
 *   },
 *   removeItem: (key) => {
 *     delete cache[key];
 *   },
 * };
 * ```
 */
interface PersistStorage {
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***getItem***:
     * reads a persisted string value by key.
     * @returns persisted value, or `null` when no value exists.
     */
    getItem(key: string): string | null;
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***setItem***:
     * writes a serialized string value by key.
     */
    setItem(key: string, value: string): void;
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***removeItem***:
     * removes a persisted value by key.
     */
    removeItem(key: string): void;
}
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***PersistOptions***:
 * configuration object accepted by `persist`.
 * @description
 * Controls where state is stored, which keys are persisted and how older
 * snapshots are migrated. The storage backend is synchronous and string-based,
 * matching `localStorage`, `sessionStorage` and small custom adapters.
 * @example
 * ```ts
 * persist(nexus, {
 *   key: "counter",
 *   include: ["count"],
 *   version: 2,
 *   migrate: (state, from) => from === 1 ? { count: state.value } : state,
 * });
 * ```
 */
interface PersistOptions<S> {
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***key***:
     * storage key used for the persisted snapshot.
     */
    key: string;
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***storage***:
     * storage backend used by `persist`.
     * @description
     * Defaults to `localStorage` when it is available. If no storage is available,
     * `persist` becomes a no-op and returns an empty cleanup function.
     */
    storage?: PersistStorage;
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***include***:
     * state keys that should be persisted.
     * @description
     * Omit `include` to persist the whole state.
     */
    include?: (keyof S)[];
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***version***:
     * persisted schema version.
     * @description
     * Bump this number when the persisted shape changes so `migrate` can transform
     * older snapshots.
     */
    version?: number;
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***migrate***:
     * transforms an older persisted snapshot into the current state shape.
     * @param persisted raw persisted state object.
     * @param from version stored in the persisted snapshot.
     * @returns partial state to hydrate into the nexus.
     */
    migrate?: (persisted: RecordAny, from: number) => Partial<S>;
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***debounce***:
     * coalesce rapid updates into a single write after `ms` of quiet.
     * @description
     * Useful for high-frequency updates (typing, dragging) so persistence doesn't
     * hit storage on every change. A pending write is flushed on cleanup and on the
     * page's `pagehide` event, so the last change isn't lost. Omit for immediate
     * writes.
     */
    debounce?: number;
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***onError***:
     * receives storage, JSON parse or serialization errors.
     * @description
     * Errors are reported here instead of being thrown from `persist`.
     */
    onError?: (error: unknown) => void;
}
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***persist***:
 * syncs a nexus with persistent storage.
 * @description
 * Hydration is labelled `source: "storage"` (visible to subscribers)
 * and carries a private `meta` marker; the write-back guard keys off that marker,
 * so loading from disk never echoes back — and no user `source` (even an action
 * named `"storage"`) can be mistaken for hydration. Returns a cleanup function
 * that stops persisting future updates.
 * @param nexus nexus instance created by `createNexus` or `createReactNexus`.
 * @param options persistence configuration.
 * @returns cleanup function that unsubscribes the persistence listener.
 * @example
 * ```ts
 * import { createNexus, persist } from "nexus-state";
 *
 * const nexus = createNexus({ state: { count: 0 } });
 *
 * const stopPersisting = persist(nexus, {
 *   key: "counter",
 *   include: ["count"],
 * });
 *
 * stopPersisting();
 * ```
 */
declare function persist<S extends RecordAny, A extends RecordAny>(nexus: Nexus<S, A>, options: PersistOptions<S>): () => void;

export { createActs, createComputed, createNexus, persist };
export type { ActsCreate, ActsCreateUnion, ActsPart, Computed, ComputedAction, ComputedHandle, ComputedHandles, ComputedOptions, ComputedValues, Dependencies, EqualityFn, Getter, Middleware, Nexus, NexusOptions, Observer, PersistOptions, PersistStorage, SetContext, Setter, Source$1 as Source, UpdateContext };
