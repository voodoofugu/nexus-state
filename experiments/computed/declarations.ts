import { createNexus as core } from "../../src/index";
import type { Getter, Setter, Nexus, Observer } from "../../src/index";
import { computed } from "./index";

type Fields = Record<string, unknown>;
type Source<S extends Fields> = Pick<Nexus<S, never>, "get" | "subscribe">;
export type Handle<T> = {
  get(): T;
  subscribe(fn: Observer<T>, error?: Observer<unknown>): () => void;
};
export type Handles<D> = { readonly [K in keyof D]: Handle<D[K]> };
export type Computed<S, D> = {
  [K in keyof D]: (state: Readonly<S>, computed: Readonly<D>) => D[K];
};

type Output<C> = { [K in keyof C]: C[K] extends (...args: never[]) => infer V ? V : never };
export function createNexus<S extends Fields, A extends Fields = Record<string, never>>(options: {
  state: S;
  computed?: never;
  acts?: (get: Getter<S>, set: Setter<S>) => A;
}): Nexus<S, A>;
export function createNexus<
  S extends Fields,
  C extends Record<string, (state: Readonly<S>, values: never) => unknown>,
  A extends Fields = {},
>(options: {
  state: S;
  computed: C & Partial<Record<Extract<keyof C, string extends keyof S ? never : keyof S>, never>>;
  acts?: (get: Getter<S>, set: Setter<S>, computed: Handles<Output<C>>) => A;
}): Nexus<S, A> & { readonly computed: Handles<Output<C>> };
export function createNexus<S extends Fields, D extends Fields, A extends Fields>(options: {
  state: S;
  computed?: Computed<S, D>;
  acts?: (get: Getter<S>, set: Setter<S>, computed: Handles<D>) => A;
}) {
  if (!options.computed) return core(options as { state: S });

  return instantiate(options.state, options.computed, options.acts);
}

export function instantiate<S extends Fields, D extends Fields, A extends Fields>(
  state: S,
  definitions: Computed<S, D>,
  factory?: (this: A, get: Getter<S>, set: Setter<S>, computed: Handles<D>) => A,
) {
  const handles = Object.create(null) as Handles<D>;
  const values = Object.create(null) as D;

  let source: Source<S>;

  for (const key of Object.keys(definitions)) {
    if (key in state || key === "*") throw Error("Conflicting computed field " + key);
    const project = definitions[key]!;
    Object.defineProperty(handles, key, {
      enumerable: true,
      configurable: true,
      get() {
        const field = computed(source, (state) => project(state, values));
        Object.defineProperty(handles, key, { value: field, enumerable: true });
        return field;
      },
    });
    Object.defineProperty(values, key, { get: () => handles[key]!.get(), enumerable: true });
  }
  const store = core<S, A>({
    state,
    acts(this: A, get, set) {
      source = { get, subscribe: (fn, keys) => store.subscribe(fn, keys) };
      return factory?.call(this, get, set, handles) ?? ({} as A);
    },
  });
  // JS callers can pass arbitrary keys even though Setter<S> rejects them in TS.
  store.middleware((_, next) => {
    for (const key in handles) if (key in next) throw Error("Read-only computed field " + key);
  });
  return Object.assign(store, { computed: handles });
}

export function withSelect<S extends Fields, A extends Fields>(source: Nexus<S, A>) {
  return Object.assign(source, {
    select: <T>(fn: (state: Readonly<S>) => T) => computed(source, fn),
  });
}

export function select<S extends Fields, T>(source: Source<S>, project: (state: Readonly<S>) => T): Handle<T>;
export function select<S extends Fields, T>(
  project: (state: Readonly<S>) => T,
  sources: readonly [Source<S>],
): Handle<T>;
export function select<S extends readonly [Fields, Fields, ...Fields[]], T>(
  project: (states: { readonly [K in keyof S]: Readonly<S[K]> }) => T,
  sources: readonly [...{ [K in keyof S]: Source<S[K]> }],
): Handle<T>;
export function select(first: unknown, second: unknown) {
  if (typeof first !== "function") return computed(first as Source<Fields>, second as (s: Fields) => unknown);
  const [source, ...others] = second as Source<Fields>[];
  if (!source) throw Error("Expected at least one source");
  if (!others.length) return computed(source, (s) => first(s));
  // Keep the stores separate and track only the secondary fields actually read.
  const rest = others.map((store) => {
    const view = Object.create(null);
    for (const key of Object.keys(store.get())) {
      let field: Handle<unknown> | undefined;
      Object.defineProperty(view, key, {
        enumerable: true,
        get: () => (field ??= computed(store, (s) => s[key])).get(),
      });
    }
    return view;
  });
  return computed(source, (state) => first([state, ...rest]));
}
