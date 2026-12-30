import type { Getter, Nexus, Setter } from "../../src/index";
import { computed } from "./index";
import { instantiate, type Computed, type Handles, type Handle } from "./declarations";

type Fields = Record<string, unknown>;
type Stores = Record<string, Pick<Nexus<Fields, never>, "get" | "subscribe">>;
type Outputs<C> = { readonly [K in keyof C]: C[K] extends (...args: never[]) => infer R ? R : never };
type Dependencies<R> = {
  readonly [K in keyof R]: R[K] extends { get: Getter<infer S>; computed: Handles<infer D> }
    ? Readonly<S & D>
    : R[K] extends { get: Getter<infer S> }
      ? Readonly<S>
      : never;
};

// Getters defer subscriptions to the tracked graph. No extra public selector.
function views(stores: Stores) {
  const result: Fields = Object.create(null);
  for (const [name, store] of Object.entries(stores)) {
    const view: Fields = Object.create(null);
    const derived = (store as { computed?: Handles<Fields> }).computed;
    for (const key of Object.keys(store.get())) {
      let handle: Handle<unknown> | undefined;
      Object.defineProperty(view, key, {
        enumerable: true,
        get: () => (handle ??= computed(store, (s) => s[key])).get(),
      });
    }
    for (const key of Object.keys(derived ?? {}))
      Object.defineProperty(view, key, { enumerable: true, get: () => derived![key]!.get() });
    result[name] = view;
  }
  return result;
}

export function createModel<S extends Fields, C, R extends Stores = {}, A extends Fields = {}>(options: {
  state: S;
  dependencies?: R;
  computed: C &
    ThisType<{
      readonly state: Readonly<S>;
      readonly computed: Outputs<C>;
      readonly dependencies: Dependencies<R>;
    }>;
  acts?: (get: Getter<S>, set: Setter<S>, computed: Handles<Outputs<C>>) => A;
}): Nexus<S, A> & { readonly computed: Handles<Outputs<C>> } {
  const dependencies = views(options.dependencies ?? {});
  const definitions: Record<string, (s: Readonly<S>, d: Outputs<C>) => unknown> = Object.create(null);
  for (const [name, fn] of Object.entries(options.computed as Fields)) {
    if (typeof fn !== "function") throw Error("Expected computed method " + name);
    definitions[name] = (state, computed) => fn.call({ state, computed, dependencies });
  }
  return instantiate(options.state, definitions as Computed<S, Outputs<C>>, options.acts);
}
