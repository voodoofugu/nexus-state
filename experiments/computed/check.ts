import { createNexus as core } from "../../src/index";
import { createNexus, select, withSelect } from "./declarations";
import { state, totals } from "./cart";
const cart = createNexus({
  state,
  computed: totals,
  acts: (get, set, computed) => ({ read: () => computed.total.get() }),
});
const v: number = cart.computed.total.get();
const x: number = cart.acts.read();
const z: number = select((s) => s.price, [cart]).get();
const q: number = select(([s, c]) => s.price * c.rate, [cart, core({ state: { rate: 2 } })]).get();
const p: number = withSelect(cart)
  .select((s) => s.price)
  .get();
const direct: number = select(cart, (s) => s.price).get();
const simple = createNexus({
  state,
  computed: { total: (s) => s.price * s.quantity },
  acts: (_, __, c) => ({ amount: () => c.total.get() }),
});
const amount: number = simple.acts.amount();
// @ts-expect-error no derived writes
cart.computed.total.set(1);
// @ts-expect-error derived fields stay outside raw state
cart.get("total");
// @ts-expect-error numeric result
const invalid: string = simple.computed.total.get();
// @ts-expect-error one namespace for bindings
createNexus({ state, computed: { price: () => 1 } });
// @ts-expect-error tuple entries remain distinct
select(([s, c]) => c.price, [cart, core({ state: { rate: 2 } })]);
// @ts-expect-error action result is numeric
const wrong: string = cart.acts.read();
// @ts-expect-error unknown derived field
cart.computed.noSuchKey;
