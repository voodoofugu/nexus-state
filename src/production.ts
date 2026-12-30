// The extension can identify a production build without a recorder or store references.
let announced = false;
export function markProduction() {
  if (announced || typeof window === "undefined") return;
  const key = Symbol.for("nexus.production.v1");
  if (!Object.getOwnPropertyDescriptor(window, key))
    Reflect.defineProperty(window, key, { value: true, configurable: true });
  announced = true;
}
