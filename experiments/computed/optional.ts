import { createNexus as core } from "../../src/index";
import type { Getter, Setter, Nexus, ActsPart } from "../../src/index";
import { instantiate, type Handles, type Computed } from "./declarations";

type Fields = Record<string, unknown>;
type Factory<S, D, A> = (get: Getter<S>, set: Setter<S>, computed: Handles<D>) => A;
type Extension<S, D> = { definitions: Computed<S, D>; install: typeof instantiate };

// Only this helper needs the graph at runtime.
export function createComputed<S extends Fields, D extends Fields>(
  definitions: Computed<S, D>,
): Extension<S, D> {
  return { definitions, install: instantiate };
}

export function createNexus<S extends Fields, D extends Fields, A extends Fields = {}>(options: {
  state: S;
  computed: Extension<S, D>;
  acts?: Factory<S, D, A>;
}): Nexus<S, A> & { readonly computed: Handles<D> };
export function createNexus<S extends Fields, D extends Fields, A extends Fields = {}>(options: {
  state: S;
  computed: Extension<S, D>;
  acts: readonly ActsPart<S, A>[];
}): Nexus<S, A> & { readonly computed: Handles<D> };
export function createNexus<S extends Fields, A extends Fields = Record<string, never>>(options: {
  state: S;
  computed?: never;
  acts?: (get: Getter<S>, set: Setter<S>) => A;
}): Nexus<S, A>;
export function createNexus<S extends Fields, D extends Fields, A extends Fields>(options: {
  state: S;
  computed?: Extension<S, D>;
  acts?: Factory<S, D, A> | readonly ActsPart<S, A>[];
}) {
  const { computed, acts } = options;
  if (!computed) return core(options as { state: S });
  return computed.install<S, D, A>(
    options.state,
    computed.definitions,
    typeof acts === "function"
      ? acts
      : function (get, set) {
          for (const slice of acts ?? []) Object.assign(this, slice.call(this, get, set));
          return this;
        },
  );
}
