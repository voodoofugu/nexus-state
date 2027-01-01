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
/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***ReactNexus***:
 * nexus store with React hooks added by `createReactNexus`.
 * @description
 * Includes the full framework-agnostic `Nexus` API plus `use`, `useSelector`
 * and `useRerender` hooks.
 * @example
 * ```tsx
 * const count = nexus.use("count");
 * const doubled = nexus.useSelector((state) => state.count * 2);
 * ```
 */
interface ReactNexus<S, A = Record<string, never>> extends Nexus<S, A> {
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***use***:
     * React hook that subscribes a component to the whole state or one key.
     * @description
     * Uses `useSyncExternalStore` under the hood. Passing a key creates a
     * key-level subscription so unrelated state updates do not re-render the
     * component.
     * @example
     * ```tsx
     * const state = nexus.use();
     * const count = nexus.use("count");
     * ```
     */
    use: {
        (): S;
        <K extends keyof S>(key: K): S[K];
    };
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***useSelector***:
     * React hook that derives a value from state with automatic key tracking.
     * @description
     * The keys the `selector` reads are tracked automatically (via a shallow proxy
     * over the state), so the component subscribes to exactly those keys — no
     * dependency array, and no way for deps to drift out of sync with the selector.
     *
     * The selector's **result** is compared to decide whether to re-render —
     * `Object.is` by default. Primitive results work out of the box; when the
     * selector returns a new object or array each run (e.g. `.map`, `.filter`, an
     * object literal), pass `"shallow"` for one-level equality, or a custom
     * comparator function, so an equal result does not re-render.
     *
     * Read state through the `selector` argument, not `nexus.get()` — reads that
     * bypass the argument are not tracked.
     * @param selector derives a value from the full state.
     * @param isEqual optional result comparator: `"shallow"` for built-in
     * one-level object/array equality, or your own `(a, b) => boolean`. Defaults to
     * `Object.is`.
     * @example
     * ```tsx
     * // Subscribes to `firstName` and `lastName` only — inferred from the reads.
     * const fullName = nexus.useSelector(
     *   (state) => `${state.firstName} ${state.lastName}`,
     * );
     *
     * const ids = nexus.useSelector(
     *   (state) => state.items.map((item) => item.id),
     *   "shallow",
     * );
     * ```
     */
    useSelector<R>(selector: (state: S) => R, isEqual?: "shallow" | EqualityFn<R>): R;
    /**---
     * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
     * ### ***useRerender***:
     * React hook that returns an imperative local re-render function.
     * @description
     * Use it for rare cases where a component needs to redraw because of refs or
     * other non-reactive values. Prefer state subscriptions for normal data flow.
     * @example
     * ```tsx
     * function RefreshTime() {
     *   const rerender = nexus.useRerender();
     *   return <button onClick={rerender}>{new Date().toLocaleTimeString()}</button>;
     * }
     * ```
     */
    useRerender(): () => void;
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
 * ### ***createReactNexus***:
 * creates a nexus store with React hooks.
 * @description
 * `createReactNexus` returns the full framework-agnostic nexus API plus
 * `use`, `useSelector` and `useRerender`. React is an optional peer dependency
 * and is only needed when importing `nexus-state/react`. The subscription
 * hooks use `useSyncExternalStore` from React 18 or 19.
 * In the development ESM build, Nexus DevTools can inspect the store
 * without `nexus-dom`. Choose Connect & reload to capture store creation.
 * Subscription counts include observers outside React.
 * @param options initial state, optional action and computed slices, and named store dependencies.
 * @param options.computed pure synchronous formulas receiving state, sibling values and dependency values.
 * @param options.deps stores exposed by name to formulas and actions.
 * @returns a `ReactNexus` instance with optional computed handles.
 * Subscribe to a computed field with `useSyncExternalStore(field.subscribe, field.get, field.get)`.
 * @example
 * ```tsx
 * import { createReactNexus } from "nexus-state/react";
 *
 * const nexus = createReactNexus({
 *   state: { count: 0 },
 *   acts: (get, set) => ({
 *     increment() {
 *       set({ count: get("count") + 1 });
 *     },
 *   }),
 * });
 *
 * function Counter() {
 *   const count = nexus.use("count");
 *   return <button onClick={nexus.acts.increment}>{count}</button>;
 * }
 * ```
 */
declare function createReactNexus<S extends RecordAny, C extends Definitions<S, R>, R extends StoreDependencies = never, A extends RecordAny = {}>(options: ComputedOptions<S, C, R, A>): ReactNexus<S, A> & {
    readonly computed: ComputedHandles<ComputedValues<C>>;
};
/** Read named stores through the fourth action factory argument or `this.deps` in methods. */
declare function createReactNexus<S extends RecordAny, R extends StoreDependencies, A extends RecordAny = {}>(options: DepsOptions<S, R, A>): ReactNexus<S, A>;
declare function createReactNexus<S extends RecordAny, A extends RecordAny>(options: {
    state: S;
    deps?: never;
    computed?: never;
    acts: ActsCreate<S, A>;
}): ReactNexus<S, A>;
declare function createReactNexus<S extends RecordAny, A extends RecordAny>(options: {
    state: S;
    deps?: never;
    computed?: never;
    acts: ActsPart<S, A> | ActsPart<S, A>[];
}): ReactNexus<S, A>;
declare function createReactNexus<S extends RecordAny>(options: {
    state: S;
    deps?: never;
    computed?: never;
}): ReactNexus<S, Record<string, never>>;
declare function createReactNexus<S extends RecordAny = RecordAny, A extends RecordAny = Record<string, never>, R extends StoreDependencies = never, C extends Definitions<S, R> = never>(options: (NexusOptions<S, A> & {
    deps?: never;
    computed?: never;
}) | ComputedOptions<S, C, R, A> | DepsOptions<S, R, A>): ReactNexus<S, A> & ([C] extends [never] ? {} : {
    readonly computed: ComputedHandles<ComputedValues<C>>;
});

export { createReactNexus };
export type { ReactNexus };
