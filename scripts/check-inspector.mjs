// Exercise the published exports map without a Vite alias.
import assert from "node:assert/strict";
import { createNexus } from "nexus-state";
import { createReactNexus } from "nexus-state/react";
import { createRequire } from "node:module";

globalThis.window = globalThis;
const available = Symbol.for("nexus-state.devtools.available.v1");
const flag = Symbol.for("nexus-state.devtools.record.v1");
const api = Symbol.for("nexus-state.devtools.v1");
const id = Symbol.for("nexus-state.devtools.id.v1");
const quiet = createNexus({ state: { x: 0 } });
assert.equal(window[api], undefined);
assert.equal(window[available], process.execArgv.includes("--conditions=development") ? true : undefined);
const production = Symbol.for("nexus.production.v1");
assert.equal(window[production], process.execArgv.includes("--conditions=development") ? undefined : true);
Reflect.deleteProperty(window, production);
window[flag] = true;
const core = createNexus({ state: { x: 0 } });
const react = createReactNexus({ state: { x: 0 } });
quiet.set({ x: 2 });
core.set({ x: 1 });
react.set({ x: 1 });
const cjs = createRequire(import.meta.url)("nexus-state").createNexus({
  state: { x: 0 },
});
assert.equal(window[production], true);
cjs.set({ x: 1 });
assert.equal(cjs.get[id], undefined);
if (process.execArgv.includes("--conditions=development")) {
  const snapshot = window[api].read();
  assert.deepEqual(snapshot.stores, [
    { id: 1, changes: 1 },
    { id: 2, changes: 1 },
  ]);
  assert.equal(quiet.get[id], undefined);
  window[api].stop();
  assert.equal(core.get[id], undefined);
} else {
  assert.equal(window[api], undefined);
}
console.log("Passed: core, React, CJS and inactive stores");
