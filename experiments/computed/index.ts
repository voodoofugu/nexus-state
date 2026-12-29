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
  function subscribe(fn: Observer<View>, keys: Dependencies<View>) {
    const all = keys[0] === "*";
    if (all || !keys.some(has))
      return raw.subscribe((state, ctx) => fn(expose(state), ctx), keys as Dependencies<S>);
    const values = () => keys.map((key) => get(key));
    let last: unknown[] | undefined = values();
    let stop: (() => void) | undefined;
    let watched: (keyof S)[] = [];
    let disposed = false;
    function connect() {
      const fields = new Set<keyof S>();
      const seen = new Set<string>();
      function collect(key: string) {
        if (!has(key)) {
          fields.add(key);
          return;
        }
        if (seen.has(key)) return;
        seen.add(key);
        const inputs = entries.get(key)?.inputs;
        if (!inputs) fields.add("*");
        else inputs.forEach((_, name) => collect(name));
      }
      keys.forEach((key) => collect(String(key)));
      if (stop && fields.size === watched.length && watched.every((k) => fields.has(k))) return;
      watched = fields.has("*") ? ["*"] : Array.from(fields);
      stop?.();
      stop = raw.subscribe(update, watched);
    }
    function update(state: S, ctx?: UpdateContext) {
      if (disposed) return;
      let next: unknown[];
      try {
        next = values();
      } catch {
        last = undefined;
        connect();
        fn(expose(state), ctx);
        return;
      }
      // Dependencies may have changed even if the derived result stayed equal.
      connect();
      if (last && next.every((v, i) => Object.is(last![i], v))) return;
      last = next;
      fn(expose(state), ctx);
    }
    connect();
    return () => {
      disposed = true;
      stop?.();
    };
  }
  return { ...raw, get, subscribe, set: writable(raw.set) };
}
