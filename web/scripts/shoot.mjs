// Screenshots of the built site: node web/scripts/shoot.mjs outDir "name=path[@selector]" ...
// e.g. node web/scripts/shoot.mjs /tmp/s "heat=chart.html?type=heatmap@.c-demo" "home=#gallery"
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(process.env.PLAYWRIGHT_CORE || "/workspace/scholarnet/web/package.json");
const { chromium } = require("playwright-core");
const DIST = join(dirname(fileURLToPath(import.meta.url)), "../dist");
const PREFIX = "/superlight-map/";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain; charset=utf-8" };
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  let file = join(DIST, decodeURIComponent(url.pathname.slice(PREFIX.length)));
  try {
    if (statSync(file).isDirectory()) file = join(file, "index.html");
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  } catch { res.writeHead(404); res.end("not found"); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}${PREFIX}`;
const [out, ...specs] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
for (const spec of specs) {
  const [name, rest] = spec.split(/=(.*)/s);
  const [path, sel] = rest.split("@");
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(BASE + path, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  if (sel) {
    const el = await page.$(sel);
    await el.scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    await el.screenshot({ path: `${out}/${name}.png` });
  } else await page.screenshot({ path: `${out}/${name}.png` });
  console.log(name, errors.length ? errors.join(" | ") : "ok");
  await ctx.close();
}
await browser.close();
server.close();
