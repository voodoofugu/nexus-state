#!/bin/sh
set -eu
node_modules/.bin/tsc --noEmit --target es2019 --skipLibCheck --strict --moduleResolution node --esModuleInterop experiments/computed/types.ts experiments/computed/measure.ts
node_modules/.bin/vitest run tests/computed-prototype.test.ts
work=$(mktemp -d)
trap 'rm -f "$work/measure.mjs"; rmdir "$work"' EXIT
node_modules/.bin/rolldown experiments/computed/measure.ts -f esm -o "$work/measure.mjs" --platform node
node --expose-gc "$work/measure.mjs"
