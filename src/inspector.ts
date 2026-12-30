// Development entry only. Install once at store creation, never subscribe to state.
type Weak<T extends object> = { deref(): T | undefined };
type Field = { key: string; kind: string; subscriptions: number };
type Change = {
  action?: string;
  id: number;
  seq: number;
  keys: string[];
  total: number;
};
type Probe = { fields(): Field[]; stop(): void };
type RecordEntry = { probe: Weak<Probe>; changes: number };
const storeKey = Symbol.for("nexus-state.devtools.id.v1");
const sessionKey = Symbol.for("nexus-state.devtools.v1");
const available = Symbol.for("nexus-state.devtools.available.v1");
const request = Symbol.for("nexus-state.devtools.record.v1");
const safe = (key: PropertyKey) =>
  typeof key === "string" && /^[a-zA-Z_$][\w$.-]{0,63}$/.test(key)
    ? key
    : "anonymous";

// Do not instantiate lazy handles or retain a store just to inspect it.
export let observedComputed: WeakMap<object, () => number> | undefined;

function recording() {
  observedComputed = new WeakMap();
  const stores = new Map<number, RecordEntry>();
  const events: Change[] = [];
  let active = 0;
  let next = 0,
    seq = 0,
    timer = 0;
  function stop() {
    window.clearTimeout(timer);
    stores.forEach(({ probe }) => probe.deref()?.stop());
    stores.clear();
    events.length = 0;
    Reflect.deleteProperty(window, sessionKey);
    Reflect.deleteProperty(window, request);
    current = undefined;
    observedComputed = undefined;
  }
  function keepAlive() {
    window.clearTimeout(timer);
    timer = window.setTimeout(stop, 30000);
  }
  function read(cursor = 0, selected = 0) {
    keepAlive();
    const list: { id: number; changes: number }[] = [];
    let fields: Field[] = [];
    stores.forEach((entry, id) => {
      const probe = entry.probe.deref();
      if (!probe) {
        stores.delete(id);
        return;
      }
      if (list.length >= 500) return;
      list.push({ id, changes: entry.changes });
      if (id === selected) fields = probe.fields();
    });
    const after = Number.isSafeInteger(cursor) && cursor >= 0 ? cursor : 0;
    return {
      stores: list,
      fields,
      selected,
      cursor: seq,
      dropped: Math.max(0, seq - 256 - after),
      events: events
        .filter((e) => e.seq > after)
        .map((e) => ({ ...e, keys: e.keys.slice() })),
    };
  }
  Object.defineProperty(window, sessionKey, {
    configurable: true,
    value: Object.freeze({
      version: 1,
      read,
      stop,
      cursor: () => seq,
      get active() {
        return active;
      },
    }),
  });
  keepAlive();
  return (probe: Weak<Probe>, get: object) => {
    const id = ++next;
    Object.defineProperty(get, storeKey, { value: id, configurable: true });
    const entry = { probe, changes: 0 };
    stores.set(id, entry);
    return (
      keys: readonly PropertyKey[] | "*",
      action: string | undefined,
      dispatch: () => void,
    ) => {
      entry.changes++;
      if (events.length === 256) events.shift();
      events.push({
        id,
        seq: ++seq,
        ...(action ? { action: safe(action) } : {}),
        total: keys.length,
        keys: keys === "*" ? ["all-fields"] : keys.slice(0, 64).map(safe),
      });
      const previous = active;
      active = seq;
      try {
        dispatch();
      } finally {
        active = previous;
      }
    };
  };
}
let current: ReturnType<typeof recording> | undefined;

export const markProduction: (() => void) | undefined = undefined;

export function instrument<S extends object, C>(
  get: () => S,
  listeners: Map<keyof S | "*", Set<C>>,
  notify: (
    keys: (keyof S)[] | "*",
    context?: import("./types/core").UpdateContext,
    action?: string,
  ) => void,
  install: (fn: typeof notify) => void,
  handles?: object,
) {
  if (typeof window === "undefined") return;
  if (!Object.getOwnPropertyDescriptor(window, available))
    Reflect.defineProperty(window, available, { value: true, configurable: true });
  if (Object.getOwnPropertyDescriptor(window, request)?.value !== true) return;
  const Ref = (
    window as unknown as { WeakRef?: new (value: Probe) => Weak<Probe> }
  ).WeakRef;
  if (!Ref || (!current && Object.getOwnPropertyDescriptor(window, sessionKey)))
    return;
  const register = current ?? (current = recording());
  const probe: Probe = {
    stop() {
      install(notify);
      Reflect.deleteProperty(get, storeKey);
    },
    fields() {
      const state = get();
      try {
        const fields = Object.keys(state)
          .slice(0, 500)
          .map((key) => {
            const prop = Object.getOwnPropertyDescriptor(state, key);
            const kind =
              !prop || !("value" in prop)
                ? "accessor"
                : prop.value === null
                  ? "null"
                  : Array.isArray(prop.value)
                    ? "array"
                    : typeof prop.value;
            return {
              key: safe(key),
              kind,
              subscriptions: listeners.get(key as keyof S)?.size ?? 0,
            };
          });
        if (handles && fields.length < 500) {
          for (const key of Object.keys(handles)) {
            if (fields.length === 500) break;
            const handle = Object.getOwnPropertyDescriptor(handles, key)?.value;
            const reader = handle && Object.getOwnPropertyDescriptor(handle, "get")?.value;
            fields.push({
              key: safe(key),
              kind: "computed",
              subscriptions: observedComputed?.get(reader)?.() ?? 0,
            });
          }
        }
        return [
          ...fields,
          {
            key: "all-fields",
            kind: "wildcard",
            subscriptions: listeners.get("*")?.size ?? 0,
          },
        ];
      } catch {
        return [];
      }
    },
  };
  const emit = register(new Ref(probe), get);
  // The live store owns the probe. The session itself has only a weak reference.
  install(
    Object.assign(
      ((keys, context, action) => {
        emit(keys, action, () => notify(keys, context));
      }) as typeof notify,
      { probe },
    ),
  );
}
