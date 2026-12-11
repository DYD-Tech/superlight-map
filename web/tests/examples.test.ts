/// <reference types="node" />
// Every AI-ready example must typecheck against the real library types,
// for the default state and for each control value on its own.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { CHART_API, defaultState, exampleCode, type DemoState } from "../src/catalog/api";
import { RECIPES } from "../src/catalog/recipes";

describe("AI-ready examples typecheck", () => {
  it("compiles every example variant with strict TypeScript", () => {
    const dir = mkdtempSync(join(tmpdir(), "slm-examples-"));
    const files: string[] = [];
    const write = (name: string, code: string) => {
      const f = join(dir, name);
      writeFileSync(f, `${code}\nexport {};\n`);
      files.push(f);
    };
    writeFileSync(join(dir, "shim.d.ts"), 'declare module "superlight-map/style.css";\n');
    files.push(join(dir, "shim.d.ts"));
    for (const [id, api] of Object.entries(CHART_API)) {
      let n = 0;
      write(`${id}-${n++}.ts`, exampleCode(id));
      for (const c of api.controls) {
        const values = c.kind === "select" ? c.options!.map((o) => o.value) : c.kind === "toggle" ? [true, false] : [c.min, c.max];
        for (const v of values) write(`${id}-${n++}.ts`, exampleCode(id, { ...defaultState(id), [c.key]: v } as DemoState));
      }
    }
    for (const r of RECIPES) write(`recipe-${r.id}.ts`, r.code);
    const program = ts.createProgram(files, {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
      paths: {
        "superlight-map": [resolve(__dirname, "../../packages/superlight-map/src/index.ts")],
        "superlight-map/data/elevation": [resolve(__dirname, "../../packages/superlight-map/src/data/elevation.ts")],
        "@napi-rs/canvas": [resolve(__dirname, "../../packages/superlight-map/node_modules/@napi-rs/canvas")],
      },
      types: ["node"],
      typeRoots: [resolve(__dirname, "../node_modules/@types")],
    });
    const diags = ts
      .getPreEmitDiagnostics(program)
      .filter((d) => d.file?.fileName.startsWith(dir))
      .map((d) => `${d.file!.fileName.slice(dir.length + 1)}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`);
    expect(files.length).toBeGreaterThan(50);
    expect(diags).toEqual([]);
  }, 60_000);
});
