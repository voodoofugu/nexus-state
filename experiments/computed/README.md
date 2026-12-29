# Shared derived fields experiment

Run `sh experiments/computed/run.sh` from the repository root. This module is outside
the package exports. The factory isolates the experiment until the cost of subscriptions
is resolved. The intended public entry point would be an optional property on createNexus.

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

At 100 subscribers the shared count ran once per relevant write, but each subscriber
still retained an independent dependency list and callbacks. Next test a single
upstream subscription per active field with fan-out, released after the last listener.
Keep ordinary stores on the existing path.
