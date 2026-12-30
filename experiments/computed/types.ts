import { createNexus } from "../../src/index";
import { computed, createComputedNexus } from "./index";
const cart = createComputedNexus({
  state: { price: 10, qty: 2 },
  computed: { total: (s) => s.price * s.qty },
  acts: (get, set) => ({
    add() {
      set({ qty: get("qty") + 1 });
      return get("total");
    },
  }),
});
const total: number = cart.get("total");
const updated: number = cart.acts.add();
// @ts-expect-error derived fields are read-only
cart.set({ total: 11 });
// @ts-expect-error no unknown fields
cart.get("missing");
// @ts-expect-error inferred as number
const bad: string = cart.get("total");
const nested = createComputedNexus<{ x: number }, { a: number; b: string }>({
  state: { x: 1 },
  computed: { a: (s) => s.x + 1, b: (s) => String(s.a) },
});
const label: string = nested.get().b;

const price = createNexus({ state: { cents: 100 } });
const amount = computed(price, (s) => s.cents / 100);
const result: number = amount.get();
amount.subscribe((value) => value.toFixed());
// @ts-expect-error projected values are read-only
amount.set(0);
// @ts-expect-error standalone computations never extend the source state
price.get("amount");
