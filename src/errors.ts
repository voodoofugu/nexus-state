type Code =
  | "RESERVED_ACTION"
  | "COMPUTED_CYCLE"
  | "COMPUTED_CONFLICT"
  | "INVALID_COMPUTED"
  | "READ_ONLY_COMPUTED";

export function stateError(code: Code, message: string, Type: ErrorConstructor | TypeErrorConstructor = Error) {
  return Object.assign(new Type(`[${code}] ${message}`), { name: "nexus-state", code });
}
