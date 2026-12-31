![nexus-state logo](https://github.com/voodoofugu/nexus-state/raw/main/src/assets/01-banner-logo.png)

<h2></h2>

### Table of contents

- [About](#about)
- [Documentation](#documentation)
- [Installation](#installation)
- [Quick start](#quick-start)
- [API](#api)
- [Recipes](#recipes)
- [Nexus DevTools](#nexus-devtools)
- [License](#license)

<h2></h2>

### About

Lightweight, framework-agnostic state management with optional actions, React
bindings, and traceable updates. Designed for simplicity and performance, with
first-class TypeScript inference.

**What makes it different:**

- **Traceable state.** Pass a source such as `"server"` to `set` so middleware
  and subscribers can identify the update. Synchronous actions supply their
  own name by default.
- **Key-level subscriptions.** Watch individual state keys. React selectors
  automatically track the top-level keys they read.
- **Optional React.** The core has zero dependencies and no React. Persistence is
  available from the main entry point; React hooks live behind a separate entry
  point you opt into.
- **Inference-first types.** State and actions are inferred from your config —
  you rarely write a generic by hand.
- **Computed fields.** Share lazy calculations across actions, subscribers and
  named stores using the same core entry point.

<h2></h2>

### Documentation

This README is the source of truth. The
[documentation site](https://voodoofugu.github.io/nexus-state/) presents the
same material with search, an API tree and live navigation.

<h2></h2>

### Installation

```bash
npm install nexus-state
```

React is an **optional** peer dependency. The hooks in `nexus-state/react`
use `useSyncExternalStore`, available in React 18 and 19.

| Import                 | Contents                               | Needs        |
| ---------------------- | -------------------------------------- | ------------ |
| `nexus-state`          | `createNexus`, `createActs`, `createComputed`, `persist` | —            |
| `nexus-state/react`    | `createReactNexus`                     | react (peer) |
| `nexus-state/devtools` | `devtools` (Redux DevTools adapter)    | —            |

```js
import { createNexus, createActs, createComputed, persist } from "nexus-state";
import { createReactNexus } from "nexus-state/react";
import { devtools } from "nexus-state/devtools";
```

<h2></h2>

### Quick start

You can create two kinds of store — a framework-agnostic core, or a React store with hooks:

<details><summary><b>Framework-agnostic store</b> — <code>createNexus</code></summary>
<br>

```ts
import { createNexus } from "nexus-state";

const counter = createNexus({
  state: { count: 0 },
  acts: (get, set) => ({
    increment() {
      set((s) => ({ count: s.count + 1 }));
    },
  }),
});

counter.acts.increment();
counter.get("count"); // number — no generics needed, types are inferred
```

</details>

<details><summary><b>React store</b> — <code>createReactNexus</code> (from <code>nexus-state/react</code>)</summary>
<br>

```tsx
import { createReactNexus } from "nexus-state/react";

const counter = createReactNexus({
  state: { count: 0 },
  acts: (get, set) => ({
    increment() {
      set((s) => ({ count: s.count + 1 }));
    },
  }),
});

function Counter() {
  const count = counter.use("count"); // re-renders on change
  return <button onClick={counter.acts.increment}>{count}</button>;
}
```

</details>

<h2></h2>

### API

<details><summary><b>main</b></summary>
<br>
<ul><div>

###### **— CORE —**

<details><summary><b><code>createNexus</code></b></summary><br><ul><div>
<b>Description:</b><em><br>
creates a new framework-agnostic store (**nexus**) instance.<br>
</em><br>
<b>Parameters:</b><em><br>
<ul>
  <li><code>options</code>: object with <code>state</code> and optional <code>acts</code>, <code>computed</code> and <code>deps</code>.</li>
</ul>
</em><br>
<b>Example:</b>

```js
// your-nexus-config
import { createNexus } from "nexus-state";

const nexus = createNexus({
  state: {
    count1: 0,
    count2: 0,
  },

  acts: (get, set) => ({
    increment() {
      set((state) => ({ count1: state.count1 + 1 }));
      this.getState("count1"); // ! calling another action
    },
    getState(value) {
      console.log(`${value}:`, get(value));
    },
  }),
});

export default nexus;
```

<details><summary><b>TypeScript Snippet:</b></summary>

State and action types are inferred from your config, so most stores need no
generics:

```ts
const nexus = createNexus({
  state: { count: 0 },
  acts: (get, set) => ({
    inc() {
      set((s) => ({ count: s.count + 1 }));
    },
  }),
});

nexus.get("count"); // number
nexus.acts.inc(); // () => void
```

Pass generics explicitly only when you want to declare the shape up front:

```ts
createNexus<MyState, MyActions>({ ... });
```

</details>

</div></ul></details>

<h2></h2>

<details><summary><b><code>computed</code></b></summary><br><ul><div>

Declare read-only calculations alongside state. A handle is created on first
access and its calculation runs on first read or subscription. Use a simple
function for occasional cheap reads. Share a field when several consumers need
the same expensive calculation.

```js
import { createNexus } from "nexus-state";

const cart = createNexus({
  state: { price: 100, quantity: 2, discount: 0.1 },
  computed: {
    subtotal: state => state.price * state.quantity,
    discountAmount: (state, computed) => computed.subtotal * state.discount,
    total() {
      return this.computed.subtotal - this.computed.discountAmount;
    },
  },
  acts: (get, set, computed) => ({
    increment() {
      set({ quantity: get("quantity") + 1 });
      return computed.total.get();
    },
  }),
});

const { total } = cart.computed;
total.get(); // 180
const stop = total.subscribe((value, context) => {
  console.log(value, context?.source);
});
cart.acts.increment(); // logs 270 and "increment"
stop();
```

Formulas receive `(state, computed, deps)`. Methods also have
`this.state`, `this.computed` and `this.deps`. Both styles can appear
in the same object. A formula reads `computed.total` as a value. The action
factory receives handles as its third argument, so an action calls
`computed.total.get()` to read the current value.

A subscription establishes the initial value without calling the listener.
It follows active branches, compares results with `Object.is` and releases
upstream subscriptions when its last listener leaves. The cached result stays
available for later reads. Synchronous writes within one action deliver one
final notification per changed result. Separate stores commit independently.

Direct reads throw on errors, including cycles. Use
`total.subscribe(onValue, onError)` to handle calculation failures during
subscription. Unhandled failures and observer exceptions go to
`console.error`. A successful retry delivers the recovered value.

Both `createNexus` and `createReactNexus` expose the same computed handles.
The store hooks `use` and `useSelector` read raw state. To subscribe to the
`total` handle from the cart above, use React's `useSyncExternalStore`.

```jsx
import { useSyncExternalStore } from "react";

function CartTotal() {
  const amount = useSyncExternalStore(total.subscribe, total.get, total.get);
  return <output>{amount}</output>;
}
```

</div></ul></details>

<details><summary><b><code>deps</code></b></summary><br><ul><div>

Name the stores that a calculation or action needs. A formula tracks only
the values it reads, including computed values from another store.

```js
import { createNexus } from "nexus-state";

const cart = createNexus({
  state: { subtotal: 200 },
  computed: { total: s => s.subtotal * 0.9 },
});
const currency = createNexus({ state: { rate: 1.2 } });
const deps = { cart, currency };
const order = createNexus({
  state: { convert: true },
  deps,
  computed: {
    due: (s, _, deps) =>
      deps.cart.total * (s.convert ? deps.currency.rate : 1),
  },
  acts: (get, set, computed, deps) => ({
    quote: () => computed.due.get(),
    rate: () => deps.currency.rate,
    subtotal() { return this.deps.cart.subtotal; },
  }),
});

const stopDue = order.computed.due.subscribe(console.log);
currency.set({ rate: 1.5 }); // updates due
order.set({ convert: false }); // stops watching the rate
currency.set({ rate: 2 }); // no notification
stopDue();
```

Use `deps` with or without local computed fields. The fourth action factory
argument exposes current values. Read them inside the action to see later
changes. Methods can also read `this.deps`. The name `deps` is reserved on
the actions object when dependencies are configured. TypeScript rejects
a conflicting action. JavaScript throws `nexus-state: [RESERVED_ACTION]`.
Library errors have `name === "nexus-state"` and a stable `code` such as
`COMPUTED_CONFLICT`, `INVALID_COMPUTED`, `READ_ONLY_COMPUTED` or
`COMPUTED_CYCLE`. User exceptions keep their original identity.

In TypeScript, use `Computed<State, Results, typeof deps>` for reusable formulas
and `createActs<State, Actions, Results, typeof deps>` for action slices.
Use `{}` for `Results` when the store has no local computed fields.

Read raw and computed values through `deps` to track changes in a formula.
Direct calls to another store's `get()` inside
a closure are invisible to tracking. Keep calculations synchronous and pure,
use immutable updates, and keep the set of state keys fixed.

An action can also read a dependency without a local formula.

```js
const checkout = createNexus({
  state: { paid: false },
  deps: { cart },
  acts: (_, set, __, deps) => ({
    pay() {
      const amount = deps.cart.total;
      set({ paid: true });
      return amount;
    },
  }),
});
checkout.acts.pay(); // 180
```

</div></ul></details>

<details><summary><b><code>createComputed</code></b></summary><br><ul><div>
<b>Description:</b><em><br>
defines one reusable group of calculations. Pass a group directly to
<code>computed</code> or combine groups in an array when creating the store.
Each group can read fields from another group in the same store.
</em><br>
<b>Parameters:</b><em><br>
<ul>
  <li><code>state</code>: optional first argument that helps TypeScript infer the state type in methods.</li>
  <li><code>definitions</code>: object of named formulas.</li>
</ul>
</em><br>
<b>Example:</b>

```js
import { createNexus, createComputed, createActs } from "nexus-state";

const state = { price: 100, quantity: 2, discount: 0.1 };
const prices = createComputed({
  subtotal: s => s.price * s.quantity,
});
const discounts = createComputed({
  discountAmount: (s, fields) => fields.subtotal * s.discount,
  total() {
    return this.computed.subtotal - this.computed.discountAmount;
  },
});
const checkout = createActs((get, set) => ({
  add() { set({ quantity: get("quantity") + 1 }); },
}));
const payment = createActs((get, set, fields) => ({
  amount() { return fields.total.get(); },
}));

const cart = createNexus({
  state,
  computed: [prices, discounts],
  acts: [checkout, payment],
});

cart.acts.amount(); // 180
cart.acts.add();
cart.acts.amount(); // 270
```

**TypeScript and reusable slices**

For a chain of methods, pass a state sample to `createComputed` to infer
sibling results with TypeScript's `ThisType`. Enable `strict` or
`noImplicitThis`. The sample supplies types only. Each store reads its own
current state and owns an independent cache.

```ts
import { createActs, createComputed, createNexus } from "nexus-state";

const state = { price: 100, quantity: 2 };
const amounts = createComputed(state, {
  subtotal() { return this.state.price * this.state.quantity; },
  total() { return this.computed.subtotal * 0.9; },
});
const labels = createComputed<typeof state, { label: string }>({
  label: s => String(s.quantity),
});
type Actions = { checkout(): number };
const checkout = createActs<typeof state, Actions, { total: number }>(
  (_, __, computed) => ({ checkout: () => computed.total.get() }),
);
const cart = createNexus({ state, computed: [amounts, labels], acts: [checkout] });
cart.acts.checkout(); // 180
```

Duplicate keys, names already present in
state and the wildcard key are rejected. Only raw fields participate in
`get()`, `set()`, `reset()` and persistence. Use `cart.computed.total` for
a derived field.

For an arrow chain or mixed definitions, use an explicit result map so that
TypeScript knows the sibling names and types.

```ts
import type { Computed } from "nexus-state";

type State = { price: number; quantity: number };
type Results = { subtotal: number; total: number };
export const amounts: Computed<State, Results> = {
  subtotal: s => s.price * s.quantity,
  total: (_, c) => c.subtotal * 0.9,
};
```

</div></ul></details>

<details><summary><b><code>createActs</code></b></summary><br><ul><div>
<b>Description:</b><em><br>
creates a reusable action slice — useful for code splitting. Pass one slice
directly to <code>acts</code>, or pass several slices as an array.<br>
</em><br>
<b>Parameters:</b><em><br>
<ul>
  <li><code>create</code>: function that receives <code>get</code> and <code>set</code>. The third argument provides computed handles and the fourth provides <code>deps</code> when configured. Methods use the full acts object as <code>this</code>.</li>
</ul>
</em><br>
<b>Example:</b>

```js
// your-nexus-config
import { createNexus, createActs } from "nexus-state";

const counterActs = createActs((get, set) => ({
  increment() {
    set((state) => ({ count1: state.count1 + 1 }));
    this.getState("count1"); // ! calling another action inside
  },
  getState(value) {
    console.log(`${value}:`, get(value));
  },
}));

const nexus = createNexus({
  state: {...},
  acts: counterActs, // ! supports multiple too: [counterActs, otherActs]
});

export default nexus;
```

<details><summary><b>TypeScript Snippet:</b></summary>

```ts
type MyState = {...};
type MyActions = {...};

// `this` is typed as the complete acts object across every slice,
// so cross-slice calls are fully typed — no optional chaining needed.
const counterActs = createActs<MyState, MyActions>(function (get, set) {
  return {
    increment() {
      this.getState("count1"); // typed
    },
  };
});
```

</details>

</div></ul></details>

<h2></h2>

<details><summary><b><code>persist</code></b></summary><br><ul><div>
<b>Description:</b><em><br>
syncs a nexus with persistent storage. Hydration sets
<code>source: "storage"</code> and a private marker in <code>meta</code>.
The marker prevents writing the loaded state back to storage. User updates
with the same source still persist. The returned function stops persistence.<br>
The storage adapter is synchronous and string-based. It works with
<code>localStorage</code>, <code>sessionStorage</code>, or a custom object that
implements <code>getItem</code>, <code>setItem</code> and
<code>removeItem</code>.<br>
</em><br>
<b>Parameters:</b><em><br>
<ul>
  <li><code>nexus</code>: the store to persist.</li>
  <li><code>options.key</code>: storage key.</li>
  <li><code>options.storage</code>: storage backend (defaults to <code>localStorage</code>; no-op when unavailable).</li>
  <li><code>options.include</code>: choose which keys to persist (defaults to all).</li>
  <li><code>options.version</code> + <code>options.migrate</code>: migrate older snapshots.</li>
  <li><code>options.debounce</code>: ms to coalesce rapid updates into one write (flushed on cleanup / <code>pagehide</code>). Omit for immediate writes.</li>
  <li><code>options.onError</code>: handle storage / parse errors instead of throwing.</li>
</ul>
</em><br>
<b>Example:</b>

```tsx
import { createNexus, persist } from "nexus-state";

const nexus = createNexus({ state: { theme: "light", count: 0 } });

const stop = persist(nexus, {
  key: "my-app",
  include: ["theme"], // persist only the theme
  version: 1,
  migrate: (old) => ({ theme: old.theme ?? "light" }),
});

// later: stop() to disable persistence
```

```ts
// sessionStorage works through the same storage interface
persist(nexus, {
  key: "my-app-session",
  storage: sessionStorage,
});
```

For async loading (server, IndexedDB wrappers, files, etc.), load the data
outside of <code>persist</code> and write it with context:

```ts
const profile = await loadProfile();
nexus.set({ profile }, { source: "server" });
```

</div></ul></details>

<h2></h2>

###### **— REACT —**

<details><summary><b><code>createReactNexus</code></b></summary><br><ul><div>
<b>Description:</b><em><br>
extends <code>createNexus</code> with React-specific hooks.<br>
</em><br>
<b>Parameters:</b><em><br>
<ul>
  <li><code>options</code>: object with <code>state</code> and optional <code>acts</code>, <code>computed</code> and <code>deps</code>.</li>
</ul>
</em><br>
<b>Example:</b>

```js
// your-nexus-config
import { createReactNexus } from "nexus-state/react"; // import with /react

const nexus = createReactNexus({
  state: {
    count1: 0,
    count2: 0,
  },

  acts: (get, set) => ({
    increment() {
      set((state) => ({ count1: state.count1 + 1 }));
      this.getState("count1"); // ! calling another action
    },
    getState(value) {
      console.log(`${value}:`, get(value));
    },
  }),
});

export default nexus;
```

<details><summary><b>TypeScript Snippet:</b></summary>

```ts
// The acts generic is optional — omitting it no longer causes an error.
const nexus = createReactNexus({ state: {...}, acts: (get, set) => ({...}) });

// Explicit form, if you prefer to declare shapes:
const typed = createReactNexus<MyState, MyActions>({...});
```

</details>

</div></ul></details>

</div></ul>

</details>

<h2></h2>

<details><summary><b>nexus</b></summary>
<br>
<ul><div>

###### **— CORE —**

<details><summary><b><code>get</code></b></summary><br><ul><div>
<b>Description:</b><em><br>
returns the entire state or a specific state value. Does not subscribe.<br>
</em><br>
<b>Parameters:</b><em><br>
<ul>
  <li><code>key</code>: optional state name.</li>
</ul>
</em><br>
<b>Example:</b>

```tsx
import nexus from "your-nexus-config";

const entireState = nexus.get();
const specificValue = nexus.get("key");
```

</div></ul></details>

<h2></h2>

<details><summary><b><code>set</code></b></summary><br><ul><div>
<b>Description:</b><em><br>
updates the state with a partial object or a functional updater. Only keys that
actually change notify, and one <code>set</code> notifies once.<br>
</em><br>
<b>Parameters:</b><em><br>
<ul>
  <li><code>update</code>: partial state, or <code>(state) =&gt; partial</code>.</li>
  <li><code>context</code>: optional provenance — a string or <code>{ source, meta }</code>. Travels to middleware and subscribers.</li>
</ul>
</em><br>
<b>Example:</b>

```tsx
import nexus from "your-nexus-config";

nexus.set({ count1: 5, count2: 10 }); // partial, one notification
nexus.set((state) => ({ count1: state.count1 + 1 })); // functional

nexus.set({ user }, "server"); // provenance shortcut for { source: "server" }
nexus.set({ user }, { source: "server", meta: { requestId: 7 } });
```

<br>

> ✦ Sources: known values (`"manual" | "storage" | "server" | "external" | "reset"`) autocomplete, but any string works. Sources starting with <code>@@</code> are reserved for the library.<br>
> ✦ Batching: one <code>set</code> with several keys notifies once — the primary way to batch. <code>set</code> calls made synchronously inside an action are collapsed into one too.

</div></ul></details>

<h2></h2>

<details><summary><b><code>reset</code></b></summary><br><ul><div>
<b>Description:</b><em><br>
resets the entire state or specific keys to their initial values. Runs through
middleware and subscribers with <code>{ source: "reset" }</code>.<br>
</em><br>
<b>Example:</b>

```tsx
import nexus from "your-nexus-config";

nexus.reset(); // reset entire state
nexus.reset("count1", "count2"); // reset specific keys
```

</div></ul></details>

<h2></h2>

<details><summary><b><code>subscribe</code></b></summary><br><ul><div>
<b>Description:</b><em><br>
subscribes to changes of specific keys (or the entire state) and returns an
unsubscribe function. The observer receives the current state and the update
context.<br>
</em><br>
<b>Parameters:</b><em><br>
<ul>
  <li><code>observer</code>: <code>(state, context?) =&gt; void</code>, called when a watched key changes.</li>
  <li><code>dependencies</code>: keys to watch (required, so every subscription is explicit). Pass specific keys, or <code>["*"]</code> to watch every key.</li>
</ul>
</em><br>
<b>Example:</b>

```tsx
import nexus from "your-nexus-config";

const unsubscribe = nexus.subscribe(
  (state, context) => {
    console.log("count1 changed:", state.count1, "from", context?.source);
  },
  ["count1"],
);

// A subscriber watching several keys is notified once per update, not per key.
nexus.subscribe((state) => save(state), ["count1", "count2"]);

// Watch every key:
nexus.subscribe((state) => save(state), ["*"]);

// later: unsubscribe() to disable subscribing
```

</div></ul></details>

<h2></h2>

<details><summary><b><code>middleware</code></b></summary><br><ul><div>
<b>Description:</b><em><br>
registers a middleware to intercept and optionally modify updates. Returns a
function that removes it.<br>
</em><br>
<b>Parameters:</b><em><br>
<ul>
  <li><code>fn</code>: <code>(prev, next, context?) =&gt; next | void</code>. Return a new state to replace it, or nothing for a side effect only.</li>
</ul>
</em><br>
<b>Example:</b><br>

```jsx
import nexus from "your-nexus-config";

const remove = nexus.middleware((prev, next, context) => {
  if (context?.source === "storage") {
    console.log("Loaded from storage:", next);
  }
  // Return a modified state, or nothing for a pure side effect.
  return next;
});

// later: remove() to detach middleware
```

</div></ul></details>

<h2></h2>

<details><summary><b><code>acts</code></b></summary><br><ul><div>

<b>Description:</b><em><br>
object containing your custom actions.<br>
</em><br>
<b>Usage Example:</b>

```tsx
import nexus from "your-nexus-config";

nexus.acts.increment();
nexus.acts.getState("count1");
```

<br>

> ✦ Synchronous <code>set</code> calls in one action notify subscribers once.
> The batch uses the outer action's name as its <code>source</code>, including
> nested <code>this.other()</code> calls. The last explicit context on a
> state-changing update takes precedence. After <code>await</code>, calls to
> <code>set</code> run independently and need an explicit source for tracing.

<b>Important:</b><em><br>
regular functions support calling other actions via <code>this</code>, arrow functions are more compact but don't:
</em><br>

```js
// regular function
increment() {
  this.getState("count1"); // works
}

// arrow function
increment: () => this.getState("count1"); // not works
```

More info: [Arrow Functions](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Functions/Arrow_functions)

</div></ul></details>

<h2></h2>

###### **— REACT —**

<details><summary><b><code>use</code></b></summary><br><ul><div>
<b>Description:</b><em><br>
<code>react</code> hook to subscribe to the entire state or a single value.<br>
</em><br>
<b>Parameters:</b><em><br>
<ul>
  <li><code>key</code>: optional state name.</li>
</ul>
</em><br>
<b>Example:</b>

```tsx
import nexus from "your-nexus-config";

const entireState = nexus.use();
const specificValue = nexus.use("key");
```

<br>

> ✦ Note:<br>
> Unlike **get**, **use** triggers a re-render when the watched state changes.

</div></ul></details>

<h2></h2>

<details><summary><b><code>useSelector</code></b></summary><br><ul><div>
<b>Description:</b><em><br>
<code>react</code> hook that derives a value from state. The keys the selector
reads are <b>tracked automatically</b> — the component subscribes to exactly
those keys, with no dependency array to keep in sync. It re-renders only when the
selector's <b>result</b> changes (<code>Object.is</code> by default).<br>
</em><br>
<b>Parameters:</b><em><br>
<ul>
  <li><code>selector</code>: derives a value from the state. The keys it reads are auto-tracked.</li>
  <li><code>isEqual</code>: optional result comparator — <code>"shallow"</code> for built-in one-level equality, or your own <code>(a, b) =&gt; boolean</code>. Defaults to <code>Object.is</code>.</li>
</ul>
</em><br>
<b>Example:</b>

```tsx
import nexus from "your-nexus-config";

// Subscribes to count1 and count2 only — inferred from the reads, no deps array:
const total = nexus.useSelector((s) => s.count1 + s.count2);

// New array/object each run (.map/.filter/literal) — pass "shallow" so an
// equal result doesn't re-render:
const ids = nexus.useSelector((s) => s.items.map((i) => i.id), "shallow");

// Escape hatch — custom comparator (e.g. arrays of objects):
const rows = nexus.useSelector(
  (s) => s.users.map((u) => ({ id: u.id, name: u.name })),
  (a, b) => a.length === b.length && a.every((x, i) => x.id === b[i].id),
);
```

<br>

> ✦ Note: read state through the <code>selector</code> argument, not
> <code>nexus.get()</code> — reads that bypass the argument aren't tracked.<br>
> Comparison is on the selector's <b>result</b>: a tracked key changing re-runs
> the selector, but an equal result won't re-render. Selector/comparator are read
> from refs, so no <code>useCallback</code> is needed.

</div></ul></details>

<h2></h2>

<details><summary><b><code>useRerender</code></b></summary><br><ul><div>
<b>Description:</b><em><br>
React hook that returns a function to re-render the current component.
Call it from an event handler to refresh a value that changes outside the store.<br>
</em><br>
<b>Example:</b>

```tsx
import nexus from "your-nexus-config";

function RefreshTime() {
  const rerender = nexus.useRerender();
  return <button onClick={rerender}>{new Date().toLocaleTimeString()}</button>;
}
```

</div></ul></details>

</div></ul>

</details>

<h2></h2>

### Recipes

The Redux DevTools adapter ships with the library. The Immer and SSR examples
use the existing store API.

<details><summary><b>Redux DevTools</b> — <code>nexus-state/devtools</code></summary><br><ul><div>
<b>Description:</b><em><br>
connects the store to Redux DevTools and supports time travel. Each action
uses the update's <code>source</code> as its type, or <code>"update"</code>
when the source is missing. The adapter does nothing when the extension
is unavailable.<br>
</em><br>
<b>Parameters:</b><em><br>
<ul>
  <li><code>nexus</code>: the store to inspect.</li>
  <li><code>options.name</code>: instance name in the DevTools dropdown.</li>
  <li><code>options.enabled</code>: set <code>false</code> to disable (e.g. in production).</li>
</ul>
</em><br>
<b>Example:</b>

```ts
import { createNexus } from "nexus-state";
import { devtools } from "nexus-state/devtools";

const nexus = createNexus({ state: { count: 0 } });
const stop = devtools(nexus, { name: "MyStore" });

nexus.set({ count: 1 }, "user"); // shows up as action "user"
// stop() disconnects
```

</div></ul></details>

<h2></h2>

<details><summary><b>Nested updates with Immer</b></summary><br><ul><div>
<a href="https://immerjs.github.io/immer/">Immer</a> composes with plain
<code>set</code> in one line: <code>set(produce(get(), recipe))</code>. Mutate a
draft, get an immutable update, no manual spreading. And because <code>set</code>
diffs by reference and Immer's structural sharing keeps untouched branches, only
the keys you actually change notify their subscribers.<br><br>
<b>Setup:</b> install Immer yourself — <code>npm i immer</code>. Then wrap any
update in <code>produce(get(), …)</code> and mutate the draft freely — assign,
push, splice, delete. The draft is your typed state, so you decide what to change:

```ts
import { createNexus } from "nexus-state";
import { produce } from "immer";

const nexus = createNexus({
  state: {
    /* any shape, however nested */
  },
  acts: (get, set) => ({
    // one action can change anything on the draft:
    update() {
      set(
        produce(get(), (s) => {
          // s is your typed state — mutate whatever you need:
          // s.a.b.c = value;
          // s.list.push(item);
          // delete s.map[id];
        }),
      );
    },
  }),
});

// Outside an action it's the same one-liner:
nexus.set(
  produce(nexus.get(), (s) => {
    // mutate the draft
  }),
);
```

<br>

> ✦ `get()` types the draft, so no generics are needed. Want a bound setter? It's
> a one-liner you own: `const draft = (r) => nexus.set(produce(nexus.get(), r));`

</div></ul></details>

<h2></h2>

<details><summary><b>SSR / Next.js</b></summary><br><ul><div>
A module-level store is a singleton — on the server it's shared across every
request, so one user's state can leak into another's render. The fix: create the
store <b>per request</b> and pass it through React context instead of importing a
singleton.

```ts
// store.ts — a factory, not a singleton
import { createReactNexus } from "nexus-state/react";

export function createStore(initial?: Partial<{ count: number }>) {
  return createReactNexus({
    state: { count: 0, ...initial },
    acts: (get, set) => ({
      increment() {
        set((s) => ({ count: s.count + 1 }));
      },
    }),
  });
}

export type Store = ReturnType<typeof createStore>;
```

```tsx
// store-provider.tsx — standard React context (you own this ~10 lines)
"use client";
import { createContext, useContext, useRef, type ReactNode } from "react";
import { createStore, type Store } from "./store";

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({
  initial,
  children,
}: {
  initial?: Partial<{ count: number }>;
  children: ReactNode;
}) {
  // create once per mount/request — never re-create on render
  const ref = useRef<Store>();
  if (!ref.current) ref.current = createStore(initial);
  return (
    <StoreContext.Provider value={ref.current}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore must be used within <StoreProvider>");
  return store;
}
```

```tsx
// pass server data as `initial` (matches the server-rendered HTML):
<StoreProvider initial={{ count: serverCount }}>
  <App />
</StoreProvider>;

// in a component — read via context, then use the store's hooks:
function Counter() {
  const store = useStore();
  const count = store.use("count");
  return <button onClick={store.acts.increment}>{count}</button>;
}
```

<br>

> ✦ With persist: `localStorage` only exists on the client, so `persist` is a
> no-op on the server. Initialize the store with <b>server data</b> for the first
> render (so it matches the server HTML), and call `persist` <b>client-side after
> hydration</b> (e.g. in a `useEffect`) so stored values don't cause a hydration
> mismatch.

</div></ul></details>

<h2></h2>

### Nexus DevTools

Inspect stores in the **Nexus** panel in Chrome DevTools. The preview works
with `createNexus` and `createReactNexus` in standalone JavaScript and React
apps. You can use it without `nexus-dom` or any extra imports.
The separate `nexus-state/devtools` adapter connects to **Redux DevTools**.

**Start recording**

1. Open a trusted local app with the Nexus DevTools extension installed.
2. Open Chrome DevTools and select **Nexus**. Save any unsaved work before
   choosing **Connect & reload**. Reloading starts capture before the app
   creates its stores.
3. Select a store in **Stores**, then trigger an action in your app.
   Select a notification to follow it in **Updates**.
4. Choose **Stop** to end capture. Recording also stops after 30 seconds
   without a read from the panel.

**What the panel shows**

- **State fields** show top-level keys, their types and direct subscription counts.
  The wildcard row counts observers of all keys separately. A computed field
  can subscribe to a raw key, so the count can exceed the number of React
  components watching that key.
- **Computed fields** show names and direct subscription counts. Inspection
  leaves lazy handles untouched and never runs formulas or reads cached results.
- **Notifications** show the keys touched after middleware and batching.
  For example, if `save()` changes `count` from `1` to `2` and back to `1`,
  the panel lists `count` once under `save`. Nested actions share the outer
  action's name. Actions that produce no notification have no entry.

Capture excludes state values, action arguments, explicit context sources
and metadata. Field and action names can still reveal application structure.
The recorder keeps the latest 256 notifications with up to 64 keys each.

**Build selection**

The extension detects the build when the first store appears in the browser.

| Build | What the panel can do |
| --- | --- |
| ESM with the `development` export condition | Detect stores and start recording on reload |
| Default ESM or CommonJS | Detect the production marker only |

If **Connect & reload** is missing, check that your bundler resolves
`nexus-state` or `nexus-state/react` as ESM with the `development` condition.
Setting `NODE_ENV` alone does not select a package export. The preview
requires `WeakRef` and supports one development module instance per window.
Production builds contain no recorder. The shared `Symbol.for("nexus.production")`
property on `window` holds only `true`.

<h2></h2>

### License

[MIT](./LICENSE)
