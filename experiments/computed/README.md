# Shared derived fields experiment

Run `sh experiments/computed/run.sh` from the repository root. This module is outside
the package exports. The two API candidates share the same lazy subscription mechanism.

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

Only reads of the supplied state are tracked. Reading another standalone handle
inside a projection does not establish a dependency on it. During notification,
a standalone projection error propagates synchronously through the write and can
interrupt subsequent observers. Error delivery is still an open API question.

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

Run `sh experiments/computed/run.sh --compare` with commit fb17946 available
locally to include the original implementation under the same harness. The
previous and computed modes compare named fields before and after sharing.
standalone uses the handle above. raw runs the same calculation in each
listener. The harness asserts both calculation counts and delivery counts.
The standalone memory sample retains the handle alongside its store.

Named fields share one upstream observer per active field. Multi-key listeners
deduplicate notifications by snapshot. Each standalone handle owns one upstream
observer while active. Both variants rewire changed dependencies even if the
projected value stays equal. The first listener pays the fixed bookkeeping cost.
