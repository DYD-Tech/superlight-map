// tsc keeps extensionless relative specifiers in .d.ts output; Node16/NodeNext
// consumers need explicit ".js". Rewrite them so the types work under every
// moduleResolution (bundler, node16, nodenext).
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../dist/types");

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : path.endsWith(".d.ts") ? [path] : [];
  });
}

let changed = 0;
for (const file of walk(root)) {
  const source = readFileSync(file, "utf8");
  const next = source.replace(/((?:from|import)\s*\(?\s*["'])(\.{1,2}\/[^"']+?)(["'])/g, (match, head, spec, tail) => {
    if (/\.(js|json|css)$/.test(spec)) return match;
    const base = resolve(dirname(file), spec);
    if (existsSync(`${base}.d.ts`)) return `${head}${spec}.js${tail}`;
    if (existsSync(join(base, "index.d.ts"))) return `${head}${spec}/index.js${tail}`;
    return match;
  });
  if (next !== source) {
    writeFileSync(file, next);
    changed += 1;
  }
}
console.log(`fix-dts: rewrote specifiers in ${changed} declaration files`);
