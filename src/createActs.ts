import type { ComputedAction } from "./computed";
import type { Setter, Getter, RecordAny, ActsPart } from "./types/core";

/**---
 * ## ![logo](https://raw.githubusercontent.com/voodoofugu/nexus-state/main/src/assets/nexus-state-logo.png)
 * ### ***createActs***:
 * creates a reusable action slice for `createNexus` or `createReactNexus`.
 * @description
 * Use `createActs` to split actions across files. Inside each slice, `this` is
 * typed as the complete acts object, so actions can call other actions from the
 * same or another slice.
 * @param create slice factory receiving `get`, `set`, then computed handles and named deps when configured.
 * @returns an action slice accepted by `acts: slice` or `acts: [sliceA, sliceB]`.
 * @example
 * ```ts
 * import { createActs, createNexus } from "nexus-state";
 *
 * type State = { count: number };
 * type Actions = {
 *   increment(): void;
 *   logCount(): void;
 * };
 *
 * const counterActs = createActs<State, Actions>(function (get, set) {
 *   return {
 *     increment() {
 *       set({ count: get("count") + 1 });
 *       this.logCount();
 *     },
 *     logCount() {
 *       console.log(get("count"));
 *     },
 *   };
 * });
 *
 * const nexus = createNexus<State, Actions>({
 *   state: { count: 0 },
 *   acts: counterActs,
 * });
 * ```
 */
function createActs<S extends RecordAny, A extends RecordAny = RecordAny>(
  create: (this: A, get: Getter<S>, set: Setter<S>) => Partial<A> & ThisType<A>
): ActsPart<S, A>;
/** Read computed handles via the third argument and live dependency values via the fourth. */
function createActs<S extends RecordAny, A extends RecordAny, D extends RecordAny, R extends RecordAny = never>(
  create: ComputedAction<S, A, D, R>
): ComputedAction<S, A, D, R>;
function createActs<S extends RecordAny, A extends RecordAny, D extends RecordAny, R extends RecordAny = never>(
  create: ComputedAction<S, A, D, R>
) {
  return create;
}

export default createActs;
