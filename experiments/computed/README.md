# Shared derived fields experiment

Run `sh experiments/computed/run.sh` from the repository root. This module is outside
the package exports. Both candidates subscribe lazily. Only the standalone variant tracks nested handle reads.

## Standalone JavaScript handle

```ts
import { createNexus } from "../../src/index";
import { computed } from "./index";

const cart = createNexus({ state: { price: 10, qty: 2 } });
const total = computed(cart, s => s.price * s.qty);
console.log(total.get()); // 20
const stop = total.subscribe((value, context) => console.log(value, context));
cart.set({ qty: 3 }); // 30
stop();
```

Create the handle once and share it. Each call creates an independent cache.
Reading is lazy and opens no subscription. The first listener establishes the
baseline without firing. The last unsubscribe releases the upstream subscription.
Subsequent reads validate the saved inputs. No field is added to the source state.

A synchronous projection may read other handles from this module, including
handles backed by another store. Only reads through the supplied state and
nested handle.get() calls are tracked. Raw store.get() in a closure is invisible.

```ts
const discount = createNexus({ state: { amount: 5 } });
const due = computed(discount, s => total.get() - s.amount);
const off = due.subscribe(value => render(value), error => showError(error));
```

Each active root subscribes once per source store, using the union of keys
read along active branches. A synchronous action batches writes in one store.
Separate stores commit independently. Keep projections pure and synchronous.
The collector is scoped to one module instance and restored after each read.

Direct reads throw. A failed subscription calculation calls the optional
second callback, including on initial subscription. Missing error handlers
and exceptions in observers are reported to console.error. Other observers
still run. Failures temporarily watch all keys in affected stores for recovery.
A successful retry delivers the value even if equal to the last good result.

Use a pure function or an action for occasional reads. A single subscription
with explicit keys can distribute one result efficiently to fixed consumers.
Dynamic branches, independent subscribers and shared expensive intermediate
results are the cases where automated tracking is worth measuring.

## Named fields experiment

This variant supports chained fields and action reads. Its combined view is
retained for comparison with the existing DOM benchmark.

```ts
import { createComputedNexus } from "./index";

const cart = createComputedNexus({
  state: { price: 10, qty: 2 },
  computed: { total: s => s.price * s.qty },
});
const stop = cart.subscribe(s => console.log(s.total), ["total"]);
cart.set({ qty: 3 });
console.log(cart.get("total"));
stop();
```

## Ownership

- nexus-state owns the declaration, top-level read tracking, cache per store,
  dynamic dependencies, cycle detection, result equality, subscriptions and the
  read-only contract. Actions can read the same value as subscribers. Reading
  alone does not subscribe. Snapshots enumerate only source fields.
- nexus-dom maps these fields into component reads and read-only live bindings,
  controls rendering and disposes subscriptions. Its local select(fn) returns a
  LiveValue and may span multiple stores. It does not define a named store field.
- The internal track helper is also used by the React adapter. No React or DOM
  integration is needed to run the core experiment.

Definitions must be pure and use immutable updates on a fixed set of string keys.
Enumeration disables reuse across snapshots. Use explicit state and derived types
for chained definitions (see types.ts). Only one action factory is modeled.
A previously read result stays cached until invalidation and another read or store
collection. Unsubscribing removes listeners. External mutable inputs are invisible
to tracking and require explicit invalidation outside this experiment.

## Measurements

measure.ts compares independent callbacks and a shared count across 10,000 numbers.
tick and change are microseconds per unrelated and relevant write. bytes estimates
retained JS heap per store including subscriptions after forced GC. Each pass checks
the actual calculation count. Use medians across the three passes.

Run `sh experiments/computed/run.sh --compare` with commits fb17946 and
9535e98 available locally. The harness asserts calculation and delivery counts
for both x + 1 and a scan of 10,000 numbers. Subscribers are independent except
in manual, where one fixed subscription distributes the result to a fixed array.

| Mode | Work |
| --- | --- |
| raw, acts | Recompute in every listener directly or via an action |
| manual | One action call and explicit distribution per update |
| previous, computed | Named fields before and after shared subscriptions |
| old, standalone | Standalone handle before and after nested dependency support |
| diamond | One expensive result shared by two branches feeding one subscriber group |

The comparison includes a million subscribe/unsubscribe pairs after warmup,
checks live upstream counts every round and samples heap after GC. The size
script uses Rollup, TypeScript and Terser on ESM consumers targeting ES5 and
ES2020. It asserts byte equality when the extra export is unused. These are
consumer bundle measurements, separate from the published package build.

## Declarative API comparison

Run `sh experiments/computed/run.sh --api` in nexus-state. This experiment
uses its own createNexus wrapper. Public exports and existing stores are unchanged.

```ts
import { createNexus } from "./declarations";
import { state, totals } from "./cart";

const cart = createNexus({
  state,
  computed: totals,
  acts: (get, set, computed) => ({
    increment() {
      set({ quantity: get("quantity") + 1 });
      return computed.total.get();
    },
  }),
});
const { total } = cart.computed;
const stop = total.subscribe(console.log);
cart.acts.increment();
stop();
```

cart.ts shows a reusable definition with a typed result map. Inline leaf
calculations infer their return types. For a chain, annotate the definitions
with Computed<State, Results> so the second argument has known sibling names.
The second argument holds read-only values. Action factories receive handles
as the third argument. Subscribe after construction. Handles are created on
first access and their calculations run on first read or subscription.
Reusing declarations creates independent caches. Keys shared with raw state
are rejected. This prototype models a single action factory and fixed keys.

The direct, array, method and tuple modes compare select(store, fn),
select(fn, [store]), store.select(fn) and select(([a, b]) => ..., [a, b]).
The tuple retains a second store, with independent commits and fixed keys.
The method is installed by withSelect for the comparison. The raw and manual
controls use independent calculations and one fixed distribution list.
Chain uses three named calculations. createUs includes initial subscriptions.
Use medians of the three passes. Timings are microseconds and heap is in bytes.

The size comparison isolates each consumer shape. Direct exports the one-source
implementation alone. Array includes both argument orders and multiple stores.
Method installs select on every returned instance. Declared exports the wrapper
that accepts computed even when omitted. DeclaredWithSelect additionally exports
the standalone selector. These are minified ESM fixtures, not package sizes.

## Delivery, inference and multiple stores

Run `sh experiments/computed/run.sh --delivery`. No package export changes
are required. The fixtures compare three ways of offering named fields.

- **declared** makes every createNexus import include the graph.
- **entry** models a separate computed entry with the same object syntax.
  Its active implementation is byte-identical to declared. The existing base
  entry stays untouched. No subpath has been published.
- **helper** passes a createComputed(definitions) extension to an optional
  factory. The factory can omit the graph when the helper is not imported.
  helperPlain measures the remaining dispatch code. Existing createActs
  slices can be composed as an array. They still receive get and set.
  Inline factories additionally receive the computed handles.

The graph and cache are shared across these experiments. Single-digit
differences in timing between identical builds illustrate measurement noise.
plain, optional and helperPlain contain no declared fields. entry and declared
use the same factory. methods tests contextual typing. dependencies includes
the cost of a second store. The dependency case measures writes to the primary
store. Tests also cover changes to the secondary store and branch switching.

The method experiment uses TypeScript ThisType to infer sibling outputs even
when a computation references another one. The signature is different from the
arrow form, which still needs a result map for chains. See helpers-check.ts
for positive and negative type checks. Function bodies must be synchronous.
The method prototype validates callable definitions at runtime.

```ts
const checkout = createModel({
  state: { quantity: 2 },
  dependencies: { cart, currency },
  computed: {
    subtotal() {
      return this.dependencies.cart.price * this.state.quantity;
    },
    total() {
      return this.computed.subtotal * this.dependencies.currency.rate;
    },
  },
});
```

Dependency names keep keys from different stores separate. Each dependency
exposes both raw and derived values read-only. Only values read on the active
branch are tracked. Updates from different stores commit independently.
No public selector is needed for this path.
