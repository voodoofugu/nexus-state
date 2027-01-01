import type {
  ComputedOptions,
  DepsOptions,
  ComputedValues,
  ComputedHandles,
  StoreDependencies,
  Definitions,
} from "./computed";
import { useSyncExternalStore, useCallback, useReducer, useRef } from "react";
import createNexus from "./nexus-core";
import { sameValue, shallow } from "./shallow";
import { track } from "./track";

import type {
  RecordAny,
  ReactNexus,
  NexusOptions,
  Dependencies,
  EqualityFn,
  ActsCreate,
  ActsPart,
} from "./types/core";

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
function createReactNexus<
  S extends RecordAny,
  C extends Definitions<S, R>,
  R extends StoreDependencies = never,
  A extends RecordAny = {},
>(
  options: ComputedOptions<S, C, R, A>
): ReactNexus<S, A> & { readonly computed: ComputedHandles<ComputedValues<C>> };
/** Read named stores through the fourth action factory argument or `this.deps` in methods. */
function createReactNexus<S extends RecordAny, R extends StoreDependencies, A extends RecordAny = {}>(
  options: DepsOptions<S, R, A>
): ReactNexus<S, A>;
function createReactNexus<S extends RecordAny, A extends RecordAny>(options: {
  state: S;
  deps?: never;
  computed?: never;
  acts: ActsCreate<S, A>;
}): ReactNexus<S, A>;
function createReactNexus<S extends RecordAny, A extends RecordAny>(options: {
  state: S;
  deps?: never;
  computed?: never;
  acts: ActsPart<S, A> | ActsPart<S, A>[];
}): ReactNexus<S, A>;
function createReactNexus<S extends RecordAny>(options: {
  state: S;
  deps?: never;
  computed?: never;
}): ReactNexus<S, Record<string, never>>;
// Keep the full set of options visible to Parameters<> and overload diagnostics.
function createReactNexus<
  S extends RecordAny = RecordAny,
  A extends RecordAny = Record<string, never>,
  R extends StoreDependencies = never,
  C extends Definitions<S, R> = never,
>(
  options: (NexusOptions<S, A> & { deps?: never; computed?: never })
    | ComputedOptions<S, C, R, A>
    | DepsOptions<S, R, A>
): ReactNexus<S, A> & ([C] extends [never] ? {} : { readonly computed: ComputedHandles<ComputedValues<C>> });
function createReactNexus<
  S extends RecordAny = RecordAny,
  A extends RecordAny = Record<string, never>,
>(input: unknown): ReactNexus<S, A> {
  const options = input as NexusOptions<S, A>;
  const nexus = createNexus<S, A>(options);

  // --- force a component re-render (for refs / non-reactive values) ---
  function useRerender() {
    const [, forceUpdate] = useReducer((c: number) => c + 1, 0);
    return forceUpdate as () => void;
  }

  function use(): S;
  function use<K extends keyof S>(key: K): S[K];
  function use<K extends keyof S>(key?: K): S | S[K] {
    const subscribe = useCallback(
      (callback: () => void) =>
        nexus.subscribe(callback, key !== undefined ? [key] : ["*"]),
      [key]
    );
    const getSnapshot = () =>
      key !== undefined ? nexus.get(key) : nexus.get();

    return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  }

  function useSelector<R>(
    selector: (state: S) => R,
    isEqual?: "shallow" | EqualityFn<R>
  ): R {
    // Read the latest selector / comparator through refs so the caller never has
    // to wrap them in `useCallback` to keep the subscription stable. `"shallow"`
    // resolves to the built-in one-level comparator.
    const selectorRef = useRef(selector);
    selectorRef.current = selector;
    const isEqualRef = useRef<EqualityFn<R>>(sameValue);
    isEqualRef.current =
      isEqual === "shallow"
        ? (shallow as EqualityFn<R>)
        : isEqual ?? sameValue;

    // Cache the derived value so `getSnapshot` stays referentially stable when
    // the result is unchanged, and remember which keys the selector last read.
    const cache = useRef<{ value: R } | null>(null);
    const keysRef = useRef<Dependencies<S>>(["*"]);
    const warnedRef = useRef(false);

    const getSnapshot = (): R => {
      const { value, keys } = track(nexus.get(), selectorRef.current);
      keysRef.current = keys;

      // Dev-only footgun check (runs once per hook): does the selector return a
      // *fresh* object/array of equal shallow contents on each call? Calling it
      // twice on the same state tells a derived result (`.map`, literal — new ref
      // every time) apart from a stored slice (`s => s.items` — same ref). Under
      // the default `Object.is` that forces re-renders and can loop → suggest
      // `"shallow"`. A stored ref returns the same value twice → no warning.
      if (
        typeof process !== "undefined" &&
        process.env &&
        process.env.NODE_ENV !== "production" &&
        !warnedRef.current &&
        isEqualRef.current === sameValue &&
        typeof value === "object" &&
        value !== null
      ) {
        warnedRef.current = true;
        const again = track(nexus.get(), selectorRef.current).value;
        if (!sameValue(value, again) && shallow(value, again)) {
          console.warn(
            "[nexus-state] useSelector returns a new " +
              (Array.isArray(value) ? "array" : "object") +
              " with the same contents each render, forcing extra re-renders. " +
              'Pass "shallow" as the second argument (or a custom isEqual).'
          );
        }
      }

      const prev = cache.current;
      if (prev !== null && isEqualRef.current(prev.value, value)) {
        return prev.value;
      }
      cache.current = { value };
      return value;
    };

    // Evaluate eagerly so `keysRef` reflects the keys actually read *before*
    // `subscribe` is memoized — the first render then subscribes to the real
    // keys. When a conditional selector reads a different set, `keysKey` changes
    // and useSyncExternalStore re-subscribes to the new set.
    getSnapshot();
    // Order-independent so reading the same keys in a different order doesn't
    // force a re-subscription.
    const keysKey = (keysRef.current as string[]).slice().sort().join(",");

    const subscribe = useCallback(
      (callback: () => void) => nexus.subscribe(callback, keysRef.current),
      [keysKey]
    );

    return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  }

  return {
    ...nexus,
    use,
    useRerender,
    useSelector,
  };
}

export default createReactNexus;
