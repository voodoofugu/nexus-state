import { createModel } from "./model";
import { createComputed, createNexus } from "./optional";
import { state, totals } from "./cart";

const currency = createNexus({ state: { rate: 2 } });
const cart = createModel({
  state,
  dependencies: { currency },
  computed: {
    subtotal() {
      return this.state.price * this.state.quantity;
    },
    discountAmount() {
      return this.computed.subtotal * this.state.discount;
    },
    total() {
      return (this.computed.subtotal - this.computed.discountAmount) * this.dependencies.currency.rate;
    },
  },
  acts: (_, __, computed) => ({ read: () => computed.total.get() }),
});
const total: number = cart.computed.total.get();
// @ts-expect-error strict computed output
const invalid: string = cart.computed.total.get();
const read: number = cart.acts.read();
// @ts-expect-error typed action
const invalidRead: string = cart.acts.read();
const helper = createNexus({
  state,
  computed: createComputed(totals),
  acts: (_, __, c) => ({ read: () => c.total.get() }),
});
const result: number = helper.acts.read();
// @ts-expect-error helper action preserves its result
const wrongHelper: string = helper.acts.read();
const checkout = createModel({
  state: { enabled: true },
  dependencies: { cart, currency },
  computed: {
    due() {
      return this.dependencies.cart.total * this.dependencies.currency.rate;
    },
    bad() {
      // @ts-expect-error missing dependency
      return this.dependencies.shipping.price;
    },
  },
});
const due: number = checkout.computed.due.get();
// @ts-expect-error derived result is numeric
const wrongDue: string = checkout.computed.due.get();
