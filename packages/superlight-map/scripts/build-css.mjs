// Writes dist/style.css: Leaflet's CSS (icon images inlined as data URIs, so the
// file has no relative asset paths) followed by src/styles/superlight-map.css.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const require = createRequire(import.meta.url);
const leafletCssPath = require.resolve("leaflet/dist/leaflet.css");
const leafletDir = dirname(leafletCssPath);

const leafletCss = readFileSync(leafletCssPath, "utf8").replace(/url\((['"]?)(images\/[^'")]+)\1\)/g, (_match, _q, rel) => {
  const data = readFileSync(join(leafletDir, rel)).toString("base64");
  const type = rel.endsWith(".svg") ? "image/svg+xml" : "image/png";
  return `url("data:${type};base64,${data}")`;
});
const own = readFileSync(join(root, "src/styles/superlight-map.css"), "utf8").replace(/@import\s+["']leaflet\/dist\/leaflet\.css["'];\s*/, "");

mkdirSync(join(root, "dist"), { recursive: true });
writeFileSync(join(root, "dist/style.css"), `/* Leaflet 1.9 CSS (BSD-2-Clause) */\n${leafletCss}\n${own}`);
console.log("dist/style.css written");
