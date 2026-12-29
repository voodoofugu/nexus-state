#!/bin/sh
set -eu
node_modules/.bin/tsc --noEmit --target es2019 --skipLibCheck --strict --moduleResolution node --esModuleInterop experiments/computed/types.ts experiments/computed/measure.ts
node_modules/.bin/vitest run tests/computed-prototype.test.ts
# Keep the old implementation at its original depth so both use the same core.
work=$(mktemp -d experiments/.compare.XXXXXX)
trap 'rm -f "$work/measure.mjs" "$work/main.ts" "$work/previous.ts"; rmdir "$work"' EXIT
echo 'import { measureStores } from "../computed/measure";' > "$work/main.ts"
if [ "${1:-}" = "--compare" ]; then
  git show fb17946:experiments/computed/index.ts > "$work/previous.ts"
  echo 'import { createComputedNexus } from "./previous"; measureStores(createComputedNexus);' >> "$work/main.ts"
else
  echo 'measureStores();' >> "$work/main.ts"
fi
node_modules/.bin/rolldown "$work/main.ts" -f esm -o "$work/measure.mjs" --platform node
node --expose-gc "$work/measure.mjs"
