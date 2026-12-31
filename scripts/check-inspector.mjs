// Exercise the published exports map without a Vite alias.
import assert from "node:assert/strict";
import { createNexus } from "nexus-state";
import { createReactNexus } from "nexus-state/react";
import { createRequire } from "node:module";

globalThis.window = globalThis;
const development = process.execArgv.includes("--conditions=development");
const require = createRequire(import.meta.url);
const available = Symbol.for("nexus-state.devtools.available.v1");
const flag = Symbol.for("nexus-state.devtools.record.v1");
const api = Symbol.for("nexus-state.devtools.v1");
const id = Symbol.for("nexus-state.devtools.id.v1");
const quiet = createNexus({ state: { x: 0 } });
assert.equal(window[api], undefined);
assert.equal(window[available], development ? true : undefined);
const production = Symbol.for("nexus.production");
assert.equal(window[production], development ? undefined : true);
const marker = Object.getOwnPropertyDescriptor(window, development ? available : production);
assert.equal(marker?.enumerable, false);
Reflect.deleteProperty(window, production);
window[flag] = true;
const core = createNexus({ state: { x: 0 } });
let calls = 0;
const react = createReactNexus({
  state: { x: 0 },
  computed: {
    double: (state) => {
      calls++;
      return state.x * 2;
    },
  },
});
quiet.set({ x: 2 });
core.set({ x: 1 });
react.set({ x: 1 });
const cjs = require("nexus-state").createNexus({ state: { x: 0 } });
const cjsReact = require("nexus-state/react").createReactNexus({ state: { x: 0 } });
assert.equal(window[production], true);
cjs.set({ x: 1 });
assert.equal(cjs.get[id], undefined);
assert.equal(cjsReact.get[id], undefined);
if (development) {
  const snapshot = window[api].read(0, 2);
  assert.deepEqual(snapshot.stores, [
    { id: 1, changes: 1 },
    { id: 2, changes: 1 },
  ]);
  assert.equal(quiet.get[id], undefined);
  assert.deepEqual(snapshot.fields[1], { key: "double", kind: "computed", subscriptions: 0 });
  assert.equal(calls, 0);
  const off = react.computed.double.subscribe(() => {});
  assert.equal(window[api].read(0, 2).fields[1].subscriptions, 1);
  assert.equal(calls, 1);
  off();
  window[api].stop();
  assert.equal(core.get[id], undefined);
  assert.equal(react.get[id], undefined);
  assert.equal(window[available], true);
  assert.equal(window[api], undefined);
} else {
  assert.equal(window[api], undefined);
}
console.log("Passed: core, React, CJS and inactive stores");
