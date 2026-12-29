import { rollup } from "rollup";
import { gzipSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import ts from "typescript";
import terser from "@rollup/plugin-terser";
import assert from "node:assert/strict";

const root = resolve("src/index.ts");
const experiment = resolve("experiments/computed/index.ts");
const declarations = resolve("experiments/computed/declarations.ts");
const old = execFileSync("git", ["show", "9535e98:experiments/computed/index.ts"], { encoding: "utf8" });
for (const target of [ts.ScriptTarget.ES5, ts.ScriptTarget.ES2020]) {
  let baseline;
  for (const mode of [
    "base",
    "unused",
    "old",
    "graph",
    "declared",
    "direct",
    "array",
    "method",
    "declaredWithSelect",
  ]) {
    const build = await rollup({
      input: "consumer",
      onwarn(warning, warn) {
        if (warning.code !== "THIS_IS_UNDEFINED") warn(warning);
      },
      plugins: [
        {
          name: "experiment",
          resolveId(id, importer) {
            if (id === "consumer" || id === "api" || id === root || id === experiment || id === declarations)
              return id;
            if (id.startsWith(".")) return resolve(dirname(importer), id + ".ts");
          },
          load(id) {
            if (id === "consumer") {
              if (mode === "method")
                return `import {createNexus as core} from "${root}";import {withSelect} from "${declarations}";export const createNexus=options=>withSelect(core(options));`;
              if (mode === "direct")
                return `export {createNexus} from "${root}"; export {computed as select} from "${experiment}";`;
              if (mode === "array")
                return `export {createNexus} from "${root}"; export {select} from "${declarations}";`;
              if (mode.startsWith("declared"))
                return `export {createNexus${mode === "declaredWithSelect" ? ", select" : ""}} from "${declarations}";`;
              const names = mode === "base" || mode === "unused" ? "createNexus" : "createNexus, computed";
              return "export { " + names + ' } from "api";';
            }
            if (id === "api")
              return (
                'export { createNexus } from "' +
                root +
                '";' +
                (mode === "base" ? "" : 'export { computed } from "' + experiment + '";')
              );
            const source = id === experiment && mode === "old" ? old : readFileSync(id, "utf8");
            return ts.transpileModule(source, {
              compilerOptions: {
                module: ts.ModuleKind.ESNext,
                target,
                downlevelIteration: true,
                removeComments: true,
              },
            }).outputText;
          },
        },
        terser({ ecma: target === ts.ScriptTarget.ES5 ? 5 : 2020, compress: { passes: 2 } }),
      ],
    });
    const {
      output: [{ code }],
    } = await build.generate({ format: "esm" });
    await build.close();
    if (mode === "base") baseline = code;
    if (mode === "unused") assert.equal(code, baseline);
    console.log(
      JSON.stringify({
        target: ts.ScriptTarget[target],
        mode,
        bytes: Buffer.byteLength(code),
        gzip: gzipSync(code).length,
      }),
    );
  }
}
