#!/bin/sh
set -eu
node_modules/.bin/tsc --noEmit --target es2019 --skipLibCheck --strict --moduleResolution node --esModuleInterop experiments/computed/helpers-check.ts experiments/computed/check.ts experiments/computed/types.ts experiments/computed/measure.ts experiments/computed/stress.ts
node_modules/.bin/vitest run tests/computed-prototype.test.ts tests/declarative.test.ts tests/delivery.test.ts
# Keep the old implementation at its original depth so both use the same core.
work=$(mktemp -d experiments/.compare.XXXXXX)
trap 'rm -f "$work/measure.mjs" "$work/main.ts" "$work/previous.ts" "$work/old.ts"; rmdir "$work"' EXIT
echo 'import { measureStores } from "../computed/measure";' > "$work/main.ts"
if [ "${1:-}" = "--compare" ]; then
  git show 9535e98:experiments/computed/index.ts > "$work/old.ts"
  git show fb17946:experiments/computed/index.ts > "$work/previous.ts"
  echo 'import { createComputedNexus } from "./previous"; import { computed } from "./old"; measureStores(createComputedNexus, computed);' >> "$work/main.ts"
else
  echo 'measureStores();' >> "$work/main.ts"
fi
node_modules/.bin/rolldown "$work/main.ts" -f esm -o "$work/measure.mjs" --platform node
if [ "${1:-}" = "--delivery" ]; then export DELIVERY=1; fi
if [ "${1:-}" = "--api" ]; then export API=1; fi
node --expose-gc "$work/measure.mjs"
if [ "${1:-}" = "--compare" ]; then
  CHEAP=1 node --expose-gc "$work/measure.mjs"
  node experiments/computed/size.mjs
  node_modules/.bin/rolldown experiments/computed/stress.ts -f esm -o "$work/measure.mjs" --platform node
  node --expose-gc "$work/measure.mjs"
fi
if [ "${1:-}" = "--api" ] || [ "${1:-}" = "--delivery" ]; then
  CHEAP=1 node --expose-gc "$work/measure.mjs"
  node experiments/computed/size.mjs
fi
