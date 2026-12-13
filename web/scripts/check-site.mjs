// Headless check of the built site under its GitHub Pages subpath.
//   VITE_BASE=/superlight-map/ pnpm build
//   node web/scripts/check-site.mjs [shotDir]
// Needs playwright-core and Chrome; set PLAYWRIGHT_CORE (a path that can resolve
// "playwright-core") and CHROME (executable) if the defaults below don't exist.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(process.env.PLAYWRIGHT_CORE || "/workspace/scholarnet/web/package.json");
const { chromium } = require("playwright-core");
const DIST = join(dirname(fileURLToPath(import.meta.url)), "../dist");
const N_AVAILABLE = JSON.parse(readFileSync(join(DIST, "catalog.json"), "utf8")).charts.filter((c) => c.status === "available").length;
const N_PLANNED = 42 - N_AVAILABLE;
const FIRST_PLANNED = JSON.parse(readFileSync(join(DIST, "catalog.json"), "utf8")).charts.find((c) => c.status === "planned")?.id ?? null;
const PREFIX = "/superlight-map/";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain; charset=utf-8" };
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (!url.pathname.startsWith(PREFIX)) { res.writeHead(404); return res.end("outside prefix"); }
  let file = join(DIST, decodeURIComponent(url.pathname.slice(PREFIX.length)));
  try {
    if (statSync(file).isDirectory()) file = join(file, "index.html");
    const body = readFileSync(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end("not found"); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}${PREFIX}`;
const SHOTS = process.argv[2] || "/workspace/superlight-map-screenshots/m1";
mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const results = [];
const perf = {};
const bad = [];
const ok = (name, cond, extra = "") => { results.push(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`); if (!cond) bad.push(name); };

async function open(path, { width = 1440, height = 900, reduced = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: reduced ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  const errors = [];
  const responses = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("response", (r) => responses.push([r.status(), r.url()]));
  page.on("requestfailed", (r) => errors.push(`requestfailed ${r.url()}`));
  await page.goto(BASE + path, { waitUntil: "networkidle" });
  return { ctx, page, errors, responses };
}
const non200 = (rs) => rs.filter(([s]) => s !== 200 && s !== 304);
const offsite = (rs) => rs.filter(([, u]) => !u.startsWith("http://127.0.0.1") && !u.startsWith("data:"));

// 1. Homepage
{
  const { ctx, page, errors, responses } = await open("");
  await page.waitForTimeout(800);
  ok("home: title", (await page.textContent("h1")) === "轻盈、离线、开箱即用的地图可视化");
  await page.screenshot({ path: `${SHOTS}/01-home-hero.png` });
  // scroll through gallery to trigger lazy thumbnails
  for (let y = 0; y < 4000; y += 500) { await page.mouse.wheel(0, 500); await page.waitForTimeout(60); }
  await page.waitForTimeout(400);
  const ms = await page.$$eval("canvas[data-thumb]", (cs) => cs.map((c) => [c.dataset.thumb, Number(c.dataset.paintMs ?? NaN), c.width, c.height]));
  const painted = ms.filter((m) => !Number.isNaN(m[1]));
  ok(`home: ${N_AVAILABLE} live thumbnails painted`, painted.length === N_AVAILABLE, ms.map((m) => `${m[0]} ${m[1]}ms ${m[2]}×${m[3]}`).join(", "));
  ok("home: thumbnail paint < 60 ms each", painted.every((m) => m[1] < 60), `max ${Math.max(...painted.map((m) => m[1])).toFixed(1)} ms`);
  ok(`home: ${N_PLANNED} planned cards without canvas`, (await page.$$eval(".h-card--planned", (e) => e.filter((x) => !x.querySelector("canvas")).length)) === N_PLANNED);
  const nonblank = await page.$eval('canvas[data-thumb="choropleth"]', (c) => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 120) n++; return n; });
  ok("home: choropleth thumbnail has content", nonblank > 1000, `${nonblank} bright px`);
  // filters
  // The status segment is hidden while every chart is available; drive the same filter through the page handle.
  await page.evaluate(() => window.superlightHome.setFilters({ status: "available" }));
  const vis = () => page.$$eval(".h-card", (cs) => cs.filter((c) => !c.hidden).map((c) => c.dataset.chart));
  ok(`home: status filter → ${N_AVAILABLE}`, (await vis()).length === N_AVAILABLE);
  ok("home: filter in URL", page.url().includes("status=available"));
  await page.evaluate(() => window.superlightHome.setFilters({ status: "all" }));
  await page.click('.h-chip[data-family="flows"]');
  ok("home: family chip flows → 5", (await vis()).length === 5, (await vis()).join(","));
  await page.click('.h-chip[data-family="all"]');
  await page.fill('input[data-filter="q"]', "heat");
  await page.waitForTimeout(250);
  ok("home: search heat", (await vis()).includes("heatmap"));
  await page.fill('input[data-filter="q"]', "");
  await page.waitForTimeout(250);
  ok("home: no errors", errors.length === 0, errors.join(" | "));
  ok("home: all responses 200", non200(responses).length === 0, JSON.stringify(non200(responses)));
  ok("home: no off-site requests", offsite(responses).length === 0, JSON.stringify(offsite(responses)));
  // click a card
  await page.click('.h-card[data-chart="choropleth"] a');
  await page.waitForLoadState("networkidle");
  ok("home: card opens chart page", page.url().endsWith("chart.html?type=choropleth"), page.url());
  await ctx.close();
}

// 2. Gallery with filters (paper preview, points+areas visible) screenshot
{
  const { ctx, page, errors } = await open("?theme=paper&status=available");
  await page.waitForTimeout(300);
  await page.$eval("#gallery", (el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 70));
  await page.waitForTimeout(900);
  const th = await page.$eval('[data-filter="theme"] [aria-checked="true"]', (b) => b.dataset.value);
  ok("gallery: theme from URL", th === "paper");
  await page.screenshot({ path: `${SHOTS}/02-gallery-filters-paper.png` });
  ok("gallery: no errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// 3. Choropleth chart page: live map, tooltip, control → URL + code, PNG export
{
  const { ctx, page, errors, responses } = await open("chart.html?type=choropleth");
  await page.waitForSelector(".slm-legend");
  await page.waitForTimeout(500);
  ok("chart: legend title", (await page.textContent(".slm-legend")).includes("合作论文数"));
  const box = await page.$eval("[data-map]", (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  // find China by hit-testing a grid, via the exposed map
  const pt = await page.evaluate(() => {
    const map = window.superlightChart?.map; if (!map) return null;
    const host = document.querySelector("[data-map]").getBoundingClientRect();
    const p = map.getLeaflet ? null : null; void p;
    for (let y = 40; y < host.height - 40; y += 6) for (let x = 40; x < host.width - 40; x += 6) { const h = map.hitTest({ x, y }); if (h && h.title === "中国") return { x, y }; }
    return null;
  });
  ok("chart: hitTest finds 中国", Boolean(pt));
  if (pt) {
    await page.mouse.move(box.x + pt.x, box.y + pt.y);
    await page.waitForTimeout(250);
    const tip = await page.$eval(".slm-tooltip", (t) => (t.hidden ? "" : t.textContent));
    ok("chart: tooltip on hover", tip.includes("中国"), tip);
  }
  await page.screenshot({ path: `${SHOTS}/03-chart-choropleth.png` });
  await page.selectOption('select[data-key="scheme"]', "violet");
  await page.waitForTimeout(200);
  ok("chart: control → URL", page.url().includes("scheme=violet"), page.url());
  ok("chart: control → code", (await page.textContent("#code")).includes('scheme: "violet"'));
  const dl = page.waitForEvent("download", { timeout: 5000 }).catch(() => null);
  await page.click("[data-export]");
  const d = await dl;
  ok("chart: PNG export downloads", Boolean(d) && (await d.suggestedFilename()).endsWith(".png"), d ? await d.suggestedFilename() : "none");
  ok("chart: no errors", errors.length === 0, errors.join(" | "));
  ok("chart: all responses 200", non200(responses).length === 0, JSON.stringify(non200(responses)));
  await ctx.close();
}

// 4. Proportional symbols in paper theme (screenshot) + planned + English + flows + map.html
{
  const { ctx, page, errors } = await open("chart.html?type=proportional&theme=paper&colorBy=category");
  await page.waitForSelector(".slm-legend");
  await page.waitForTimeout(600);
  ok("proportional: light map class", (await page.$$(".slm-map--light")).length === 1);
  await page.screenshot({ path: `${SHOTS}/04-chart-proportional-paper.png` });
  ok("proportional: no errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
for (const [path, check] of [
  ...(FIRST_PLANNED ? [[`chart.html?type=${FIRST_PLANNED}`, async (p) => (await p.$("[data-map]")) === null && (await p.textContent(".c-planned")).includes("规划中")]] : []),
  ["family.html", async (p) => (await p.$$(".f-tile")).length === 11],
  ["family.html?id=points", async (p) => (await p.$$(".h-card")).length >= 5 && (await p.textContent("h1")).includes("点")],
  ["family.html?id=areas&lang=en", async (p) => (await p.textContent("h1")).includes("Areas")],
  ["roadmap.html", async (p) => (await p.$$(".r-ms")).length === 4 && (await p.$$(".r-chart")).length === 42],
  ["cookbook.html", async (p) => (await p.$$(".k-recipe")).length >= 8 && (await p.$$("canvas[data-recipe]")).length >= 8],
  ["chart.html?type=markers&lang=en", async (p) => (await p.textContent("h1")).includes("Marker")],
  ["chart.html?type=flows", async (p) => (await p.$$(".c-design-list a")).length === 12],
  ["chart.html?type=labels", async (p) => (await p.$$("canvas.slm-layers")).length >= 1],
  ["chart.html?type=legend", async (p) => (await p.$$(".slm-legend")).length >= 1],
  ["chart.html?type=tooltip", async (p) => (await p.$$("canvas.slm-layers")).length >= 1],
  ["?lang=en", async (p) => (await p.textContent("h1")).startsWith("Lightweight, offline map visualization")],
  ["map.html", async (p) => (await p.$$(".leaflet-container")).length === 1 && (await p.$$("canvas")).length >= 1],
  ["map.html?theme=paper", async (p) => (await p.$$(".leaflet-container")).length === 1],
]) {
  const { ctx, page, errors, responses } = await open(path);
  await page.waitForTimeout(500);
  ok(`${path}: renders`, await check(page));
  ok(`${path}: no errors, all 200`, errors.length === 0 && non200(responses).length === 0, errors.join(" | ") + JSON.stringify(non200(responses)));
  await ctx.close();
}
// reduced motion: hero is static
{
  const { ctx, page, errors } = await open("", { reduced: true });
  const a = await page.$eval("canvas[data-hero]", (c) => c.toDataURL().length);
  await page.waitForTimeout(4500);
  const b = await page.$eval("canvas[data-hero]", (c) => c.toDataURL().length);
  ok("home reduced-motion: hero static", a === b);
  ok("home reduced-motion: no errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
// 5. catalog.json + llms.txt
{
  const ctx = await browser.newContext();
  const r1 = await ctx.request.get(BASE + "catalog.json");
  const cat = await r1.json();
  ok("catalog.json 200 + 42 charts", r1.status() === 200 && cat.charts.length === 42, `${cat.charts.filter((c) => c.status === "available").length} available`);
  ok("catalog.json example URLs under base", cat.charts.every((c) => c.page.startsWith("/superlight-map/")));
  const r2 = await ctx.request.get(BASE + "llms.txt");
  const txt = await r2.text();
  ok("llms.txt 200", r2.status() === 200 && txt.includes("# Superlight Map"), `${txt.length} chars, ${r2.headers()["content-type"]}`);
  await ctx.close();
}
// 5a. chart docs split: the gallery loads no detail docs; a chart page loads only its own doc group
{
  const docChunks = (rs) => rs.map(([, u]) => /\/assets\/(docs-[a-z0-9]+)-/.exec(u)?.[1]).filter(Boolean);
  const h = await open("");
  await h.page.waitForTimeout(600);
  ok("docs split: homepage loads no docs chunk", docChunks(h.responses).length === 0, docChunks(h.responses).join(","));
  await h.ctx.close();
  for (const [path, want] of [["chart.html?type=choropleth", "docs-p0"], ["chart.html?type=hillshade", "docs-b9"], ["chart.html?type=cluster", "docs-b1"]]) {
    const c = await open(path);
    await c.page.waitForSelector("#code");
    const got = [...new Set(docChunks(c.responses))];
    ok(`docs split: ${path} loads only ${want}`, got.length === 1 && got[0] === want && (await c.page.textContent("#code")).includes("superlight-map"), got.join(","));
    await c.ctx.close();
  }
}
// 5b. every available chart page renders its live demo without errors
{
  const ctx0 = await browser.newContext();
  const cat = await (await ctx0.request.get(BASE + "catalog.json")).json();
  await ctx0.close();
  for (const c of cat.charts.filter((x) => x.status === "available")) {
    const { ctx, page, errors, responses } = await open(`chart.html?type=${c.id}`);
    await page.waitForTimeout(400);
    const ready = await page.evaluate(() => {
      const el = document.querySelector("[data-demo]");
      return Boolean(el && el.querySelector("canvas"));
    });
    ok(`demo ${c.id}: live preview`, ready);
    ok(`demo ${c.id}: no errors, all 200`, errors.length === 0 && non200(responses).length === 0, errors.join(" | ") + JSON.stringify(non200(responses)));
    await ctx.close();
  }
}

// 5b2. interactive bivariate legend: hovering a cell focuses that class on the map
{
  const { ctx, page, errors } = await open("chart.html?type=bivariate");
  await page.waitForTimeout(500);
  const cells = await page.$$(".slm-legend [data-legend-key]");
  const frames = () => page.evaluate(() => Number(document.querySelector("canvas.slm-layers").dataset.frames));
  const before = await frames();
  if (cells.length) await cells[2].hover();
  await page.waitForTimeout(300);
  const after = await frames();
  ok("bivariate: 9 legend cells, hover repaints the map", cells.length === 9 && after > before, `${cells.length} cells, frames ${before} → ${after}`);
  ok("bivariate: no errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// 5b3. batch 4: timeline keyboard, animated change transition, small multiples, linked views
{
  const { ctx, page, errors } = await open("chart.html?type=timeline");
  await page.waitForTimeout(500);
  const label = () => page.textContent(".slm-timeline__label");
  const edges = () => page.evaluate(() => window.superlightChart.map.getLayer("graph").stats().edges);
  const all = await edges();
  await page.focus(".slm-timeline__track");
  await page.keyboard.press("Home");
  await page.waitForTimeout(150);
  const home = [await label(), await edges()];
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(150);
  const step = [await label(), await edges()];
  const aria = await page.getAttribute(".slm-timeline__track", "aria-valuetext");
  ok("timeline: Home / → drive the graph's time range", home[0] === "2014" && home[1] < step[1] && step[1] < all && aria === step[0], `all ${all}; Home ${home.join(" ")}; →→ ${step.join(" ")}; aria ${aria}`);
  await page.keyboard.press("End");
  await page.click(".slm-timeline__play");
  await page.waitForTimeout(1600);
  const playing = await label();
  ok("timeline: play advances from the start", playing !== "2014–2024", playing);
  ok("timeline: no errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
{
  const { ctx, page, errors } = await open("chart.html?type=animated-change");
  await page.waitForTimeout(500);
  const frames = () => page.evaluate(() => Number(document.querySelector("canvas.slm-layers").dataset.frames));
  const f0 = await frames();
  await page.selectOption('[data-key="year"]', "2016");
  await page.waitForTimeout(900);
  const f1 = await frames();
  const title = await page.textContent(".slm-legend__title");
  ok("animated change: year switch animates over several frames", f1 - f0 >= 8 && /2016/.test(title ?? ""), `frames ${f0} → ${f1}; legend "${title}"`);
  ok("animated change: no errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
  const r = await open("chart.html?type=animated-change", { reduced: true });
  await r.page.waitForTimeout(400);
  const g0 = await r.page.evaluate(() => Number(document.querySelector("canvas.slm-layers").dataset.frames));
  await r.page.selectOption('[data-key="year"]', "2018");
  await r.page.waitForTimeout(900);
  const g1 = await r.page.evaluate(() => Number(document.querySelector("canvas.slm-layers").dataset.frames));
  ok("animated change: reduced motion switches instantly", g1 - g0 <= 4, `frames ${g0} → ${g1}`);
  await r.ctx.close();
}
{
  const { ctx, page, errors } = await open("chart.html?type=small-multiples");
  await page.waitForTimeout(500);
  const size = await page.$eval(".slm-multiples canvas", (c) => [c.clientWidth, c.clientHeight]);
  ok("small multiples: one canvas, 2 × 2 at desktop width", size[0] > 600 && size[1] > size[0] * 0.5, size.join("×"));
  const box = await page.$eval(".slm-multiples canvas", (c) => { const r = c.getBoundingClientRect(); return [r.left, r.top, r.width]; });
  // Hover the US in the first cell: tooltip names the period.
  const cell = (box[2] - 10) / 2;
  await page.mouse.move(box[0] + cell * 0.22, box[1] + cell * 0.56 * 0.42);
  await page.waitForTimeout(250);
  const tip = await page.$eval(".slm-tooltip", (t) => (t.hidden ? "" : t.textContent));
  ok("small multiples: hover shows the cell's value", /2009/.test(tip ?? ""), tip);
  const m = await open("chart.html?type=small-multiples", { width: 390, height: 844 });
  await m.page.waitForTimeout(400);
  const cols = await m.page.$eval(".slm-multiples canvas", (c) => c.clientHeight / c.clientWidth);
  ok("small multiples: one column on phones", cols > 1.6, cols.toFixed(2));
  await m.ctx.close();
  ok("small multiples: no errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
{
  const { ctx, page, errors } = await open("chart.html?type=linked-views");
  await page.waitForTimeout(500);
  const frames = () => page.evaluate(() => Number(document.querySelector("canvas.slm-layers").dataset.frames));
  const f0 = await frames();
  await page.hover(".slm-bars [data-key]");
  await page.waitForTimeout(250);
  const f1 = await frames();
  await page.click(".slm-bars [data-key]");
  const sel = await page.textContent(".c-linked__sel");
  await page.focus(".slm-timeline__track");
  await page.keyboard.press("Home");
  await page.waitForTimeout(200);
  const top = await page.textContent(".slm-bars__value");
  ok("linked views: bar hover lights the map; click pins; timeline re-ranks", f1 > f0 && /已选/.test(sel ?? "") && Boolean(top), `frames ${f0} → ${f1}; ${sel}; top ${top}`);
  ok("linked views: no errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// 5b4. batch 5: projections, globe, scrollytelling
{
  const { ctx, page, errors } = await open("chart.html?type=projections");
  await page.waitForTimeout(500);
  const frames = () => page.evaluate(() => Number(document.querySelector("canvas.slm-layers").dataset.frames));
  const hitChina = () => page.evaluate(() => {
    const pm = document.querySelector("[data-map]").slmHost; const fit = pm.getFit();
    const p = fit.project(35, 104); const h = pm.hitTest(p); return h ? h.title : null;
  });
  const t0 = await hitChina();
  const f0 = await frames();
  const results5 = [];
  for (const id of ["robinson", "orthographic", "mercator", "equal-earth"]) {
    await page.selectOption('[data-key="projection"]', id);
    await page.waitForTimeout(250);
    results5.push(`${id}:${await page.evaluate(() => document.querySelector("[data-map]").slmHost.getProjection().id)}`);
  }
  const f1 = await frames();
  ok("projections: 4 projections switch and repaint; hitTest finds 中国 in Equal Earth", f1 - f0 >= 4 && t0 === "中国" && results5.every((r) => r.split(":")[0] === r.split(":")[1]), `frames ${f0} → ${f1}; ${t0}; ${results5.join(" ")}`);
  if (t0) {
    const box = await page.$eval("[data-map]", (el) => { const r = el.getBoundingClientRect(); return [r.x, r.y]; });
    const p = await page.evaluate(() => document.querySelector("[data-map]").slmHost.getFit().project(35, 104));
    await page.mouse.move(box[0] + p.x, box[1] + p.y);
    await page.waitForTimeout(250);
    const tip = await page.$eval("[data-map] .slm-tooltip", (t) => (t.hidden ? "" : t.textContent)).catch(() => "");
    ok("projections: tooltip on hover", /中国/.test(tip), tip);
  }
  // Central meridian: 105°E puts China in the middle; Canada is cut at the seam (75°W) and still hit-tests on both edges.
  await page.selectOption('[data-key="meridian"]', "105");
  await page.waitForTimeout(250);
  const mer = await page.evaluate(() => {
    const pm = document.querySelector("[data-map]").slmHost; const fit = pm.getFit(); const w = pm.container?.clientWidth ?? document.querySelector("[data-map]").clientWidth;
    const cn = fit.project(35, 104); const a = fit.project(58, -72); const b = fit.project(58, -100);
    return { lon0: pm.getProjection().centralMeridian, cnMid: Math.abs(cn.x - fit.cx) < 30, edges: Math.abs(a.x - b.x) > w * 0.5, ca: [pm.hitTest(a)?.title, pm.hitTest(b)?.title] };
  });
  ok("projections: central meridian 105°E centres China; Canada cut on both edges", mer.lon0 === 105 && mer.cnMid && mer.edges && mer.ca[0] === "加拿大" && mer.ca[1] === "加拿大", JSON.stringify(mer));
  ok("projections: meridian → URL + code", page.url().includes("meridian=105") && (await page.textContent("#code")).includes("centralMeridian: 105"));
  await page.selectOption('[data-key="meridian"]', "0");
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${SHOTS}/b5-projections.png` });
  const dl = page.waitForEvent("download", { timeout: 5000 }).catch(() => null);
  await page.click("[data-export]");
  const d = await dl;
  ok("projections: PNG export downloads", Boolean(d));
  ok("projections: no errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
// M4: synced inset (magnifier) and click-to-focus.
{
  const { ctx, page, errors } = await open("chart.html?type=inset&sync=1");
  await page.waitForTimeout(500);
  const state = () =>
    page.evaluate(() => {
      const h = document.querySelector("[data-map]").slmHost;
      const lm = h.getLeafletMap();
      const c = lm.getCenter();
      return { view: h.getLayer("inset").getView(), center: [c.lat, c.lng], zoom: lm.getZoom() };
    });
  const a = await state();
  await page.evaluate(() => document.querySelector("[data-map]").slmHost.getLeafletMap().panBy([240, 0], { animate: false }));
  await page.waitForTimeout(250);
  const b = await state();
  // Within one screen pixel: the inset reads the centre back from the main map's projector (pixel-snapped).
  const px1 = (z) => 360 / (256 * 2 ** z);
  const follows = (s) => Math.abs(s.view.center[1] - s.center[1]) < px1(s.zoom) && Math.abs(s.view.center[0] - s.center[0]) < px1(s.zoom) && Math.abs(s.view.zoom - (s.zoom + 2)) < 1e-6;
  ok("inset: sync follows the main map (centre, zoom + 2) while panning", follows(a) && follows(b) && Math.abs(b.center[1] - a.center[1]) > 1, JSON.stringify({ a, b }));
  const at = await page.evaluate(() => {
    const h = document.querySelector("[data-map]").slmHost;
    const r = h.getLeafletMap().getContainer().getBoundingClientRect();
    const f = h.getLayer("inset").frame(r.width, r.height);
    return { x: r.left + f.x + f.w * 0.8, y: r.top + f.y + f.h * 0.5 };
  });
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(600);
  const c = await state();
  ok("inset: click inside pans the main map there (sync)", c.center[1] > b.center[1] + 0.2, `${b.center[1].toFixed(2)} → ${c.center[1].toFixed(2)}`);
  ok("inset: sync → URL + code", page.url().includes("sync=1") && (await page.textContent("#code")).includes("sync: true"));
  ok("inset: no errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
// M4: cluster split/merge transition, off under prefers-reduced-motion.
for (const reduced of [false, true]) {
  const { ctx, page, errors } = await open("chart.html?type=cluster", { reduced });
  await page.waitForTimeout(500);
  const running = await page.evaluate(
    () =>
      new Promise((done) => {
        const h = document.querySelector("[data-map]").slmHost;
        const lm = h.getLeafletMap();
        lm.once("zoomend", () => setTimeout(() => done(h.getLayer("cluster").isTransitioning()), 60));
        lm.setZoom(lm.getZoom() + 1, { animate: false });
      }),
  );
  await page.waitForTimeout(500);
  const settled = await page.evaluate(() => document.querySelector("[data-map]").slmHost.getLayer("cluster").isTransitioning());
  ok(reduced ? "cluster: no transition under prefers-reduced-motion" : "cluster: zoom starts a split transition that settles", reduced ? running === false : running === true && settled === false, `running=${running} settled=${settled}`);
  ok(`cluster${reduced ? " (reduced motion)" : ""}: no errors`, errors.length === 0, errors.join(" | "));
  await ctx.close();
}
{
  const { ctx, page, errors } = await open("chart.html?type=globe");
  await page.waitForTimeout(400);
  const rot = () => page.evaluate(() => document.querySelector("[data-map]").slmHost.getProjection().rotate[0]);
  const r0 = await rot();
  await page.waitForTimeout(800);
  const r1 = await rot();
  await page.focus("canvas.slm-layers").catch(() => {});
  await page.evaluate(() => document.querySelector("[data-map]").slmHost.setAutoRotate(0));
  const r2 = await rot();
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(100);
  const r3 = await rot();
  ok("globe: auto-rotates; arrow keys rotate", Math.abs(r1 - r0) > 1 && Math.abs(r3 - r2) > 1, `${r0.toFixed(1)} → ${r1.toFixed(1)}; key ${r2.toFixed(1)} → ${r3.toFixed(1)}`);
  await page.screenshot({ path: `${SHOTS}/b5-globe.png` });
  ok("globe: no errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
  const r = await open("chart.html?type=globe", { reduced: true });
  await r.page.waitForTimeout(300);
  const a = await r.page.evaluate(() => document.querySelector("[data-map]").slmHost.getProjection().rotate[0]);
  await r.page.waitForTimeout(700);
  const b2 = await r.page.evaluate(() => document.querySelector("[data-map]").slmHost.getProjection().rotate[0]);
  ok("globe: reduced motion, no auto-rotation", a === b2, `${a} → ${b2}`);
  await r.ctx.close();
}
{
  const { ctx, page, errors } = await open("chart.html?type=scrollytelling");
  await page.waitForTimeout(500);
  const state = () => page.evaluate(() => { const s = document.querySelector("[data-map]").slmHost.story; const c = s.map.getLeafletMap().getCenter(); return { step: s.step, lng: c.lng, cards: document.querySelectorAll(".slm-story__card").length }; });
  const s0 = await state();
  await page.$eval("[data-map]", (el) => { const c = el.querySelectorAll(".slm-story__step")[2]; el.scrollTop = c.offsetTop - el.clientHeight * 0.3; });
  await page.waitForTimeout(1800);
  const s1 = await state();
  ok("scrollytelling: scrolling inside the demo changes step and flies the map", s0.step === 0 && s1.step === 2 && s1.lng < -15 && s0.cards === 5, JSON.stringify([s0, s1]));
  await page.screenshot({ path: `${SHOTS}/b5-scrollytelling.png` });
  await page.focus(".slm-story__card.is-active");
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(1500);
  const s2 = await state();
  ok("scrollytelling: ↓ on a card moves to the next step", s2.step === 3, JSON.stringify(s2));
  ok("scrollytelling: no errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// 5c. performance: frame rate while panning, hover repaint cost (headless, software rendering)
async function panFps(path) {
  const { ctx, page, errors } = await open(path);
  await page.waitForTimeout(500);
  const r = await page.evaluate(async () => {
    const map = window.superlightChart.map.getLeafletMap();
    const layers = document.querySelector("canvas.slm-layers");
    const f0 = Number(layers.dataset.frames), p0 = Number(layers.dataset.paintMs);
    let frames = 0;
    const t0 = performance.now();
    await new Promise((res) => {
      const step = () => {
        frames++;
        map.panBy([3, 0], { animate: false });
        if (performance.now() - t0 < 2000) requestAnimationFrame(step);
        else res();
      };
      requestAnimationFrame(step);
    });
    const secs = (performance.now() - t0) / 1000;
    const df = Number(layers.dataset.frames) - f0;
    return { fps: frames / secs, paints: df, avgPaintMs: df ? (Number(layers.dataset.paintMs) - p0) / df : 0 };
  });
  await ctx.close();
  return { ...r, errors };
}
async function hoverCost(path) {
  const { ctx, page } = await open(path);
  await page.waitForTimeout(500);
  const box = await page.$eval("[data-map]", (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const samples = [];
  for (let i = 0; i < 240; i++) {
    const before = await page.evaluate(() => { const c = document.querySelector("canvas.slm-layers"); return [Number(c.dataset.frames), Number(c.dataset.paintMs)]; });
    await page.mouse.move(box.x + 40 + ((box.w - 80) * (i % 24)) / 23, box.y + 60 + ((box.h - 120) * Math.floor(i / 24)) / 9);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const after = await page.evaluate(() => { const c = document.querySelector("canvas.slm-layers"); return [Number(c.dataset.frames), Number(c.dataset.paintMs)]; });
    if (after[0] > before[0]) samples.push((after[1] - before[1]) / (after[0] - before[0]));
  }
  await ctx.close();
  samples.sort((a, b) => a - b);
  const p95 = samples.length ? samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))] : 0;
  return { repaints: samples.length, p95, median: samples[Math.floor(samples.length / 2)] ?? 0 };
}
for (const path of ["chart.html?type=flows", "chart.html?type=choropleth", "chart.html?type=proportional", "chart.html?type=heatmap", "chart.html?type=hexbin"]) {
  const f = await panFps(path);
  perf[path] = { panFps: +f.fps.toFixed(1), panPaintMs: +f.avgPaintMs.toFixed(2) };
  ok(`perf ${path}: pan ≥ 30 fps`, f.fps >= 30, `${f.fps.toFixed(1)} fps, ${f.paints} repaints, ${f.avgPaintMs.toFixed(2)} ms/paint`);
  ok(`perf ${path}: pan paint ≤ 16 ms`, f.avgPaintMs <= 16, `${f.avgPaintMs.toFixed(2)} ms`);
  const h = await hoverCost(path);
  perf[path].hoverP95Ms = +h.p95.toFixed(2);
  perf[path].hoverRepaints = h.repaints;
  ok(`perf ${path}: hover repaint p95 ≤ 16 ms`, h.repaints > 0 && h.p95 <= 16, `${h.repaints} repaints, median ${h.median.toFixed(2)} ms, p95 ${h.p95.toFixed(2)} ms`);
}

// 5b. language picker: dydlab.com's globe icon, zh ↔ en, remembered, on every page
{
  const ICON = { viewBox: "0 0 24 24", stroke: "currentColor", strokeWidth: "1.7", circle: "9", paths: ["M3.2 9.4h17.6M3.2 14.6h17.6", "M12 3c2.5 2.5 3.7 5.5 3.7 9s-1.2 6.5-3.7 9c-2.5-2.5-3.7-5.5-3.7-9s1.2-6.5 3.7-9Z"] };
  const iconOf = (page) => page.$eval(".s-langpicker summary svg", (s) => ({ viewBox: s.getAttribute("viewBox"), stroke: s.getAttribute("stroke"), strokeWidth: s.getAttribute("stroke-width"), circle: s.querySelector("circle")?.getAttribute("r"), paths: [...s.querySelectorAll("path")].map((p) => p.getAttribute("d")), w: s.getBoundingClientRect().width }));
  const pages = ["", "family.html", "family.html?id=flows", "chart.html?type=markers", "chart.html?type=proportional&theme=paper", "cookbook.html", "roadmap.html", "map.html"];
  for (const path of pages) {
    const { ctx, page, errors } = await open(path);
    const ic = await iconOf(page);
    ok(`lang picker ${path || "home"}: dydlab globe icon`, JSON.stringify({ ...ic, w: 0 }) === JSON.stringify({ ...ICON, w: 0 }), JSON.stringify(ic));
    ok(`lang picker ${path || "home"}: 20 px icon, labelled`, ic.w === 20 && (await page.getAttribute(".s-langpicker summary", "aria-label")) === "选择语言" && (await page.getAttribute(".s-langpicker summary", "title")) === "选择语言");
    ok(`lang picker ${path || "home"}: no errors`, errors.length === 0, errors.join(" | "));
    await ctx.close();
  }
  // Click through: open the menu, pick English, it sticks across pages and reloads, then back to Chinese.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE, { waitUntil: "networkidle" });
  ok("lang: starts in Chinese", (await page.getAttribute("html", "lang")) === "zh-CN" && (await page.textContent("h1")) === "轻盈、离线、开箱即用的地图可视化");
  ok("lang: menu closed at first", !(await page.isVisible(".s-langpicker__menu")));
  await page.click(".s-langpicker summary");
  ok("lang: menu lists 简体中文 and English", (await page.$$eval(".s-langpicker__menu button", (b) => b.map((x) => x.textContent))).join() === "简体中文,English");
  await page.click('[data-lang-set="en"]');
  await page.waitForTimeout(300);
  ok("lang: English home", (await page.textContent("h1")).startsWith("Lightweight, offline map visualization") && (await page.getAttribute("html", "lang")) === "en");
  ok("lang: English remembered + ?lang=en", (await page.evaluate(() => localStorage.getItem("slm-lang"))) === "en" && page.url().includes("lang=en"));
  ok("lang: English title and description", (await page.title()) === "Superlight Map · Map visualization design library" && (await page.getAttribute('meta[name="description"]', "content")).startsWith("Superlight Map is an offline"));
  await page.screenshot({ path: `${SHOTS}/lang-home-en.png` });
  await page.click('.s-nav a[href*="roadmap.html"]');
  await page.waitForLoadState("networkidle");
  ok("lang: link keeps English", (await page.textContent("h1")) === "Roadmap" && (await page.getAttribute("html", "lang")) === "en");
  const second = await ctx.newPage();
  await second.goto(BASE + "family.html", { waitUntil: "networkidle" });
  ok("lang: new tab without ?lang uses the saved English", (await second.textContent("h1")) === "Chart families");
  await second.keyboard.press("Tab");
  await second.focus(".s-langpicker summary");
  await second.keyboard.press("Enter");
  ok("lang: keyboard opens the menu, Escape closes it", (await second.isVisible(".s-langpicker__menu")) && (await second.keyboard.press("Escape"), !(await second.isVisible(".s-langpicker__menu"))));
  await second.click(".s-langpicker summary");
  await second.click('[data-lang-set="zh"]');
  await second.waitForTimeout(200);
  ok("lang: back to Chinese", (await second.textContent("h1")).includes("图型族") && !second.url().includes("lang=") && (await second.evaluate(() => localStorage.getItem("slm-lang"))) === "zh");
  // The workbench follows the saved language.
  await second.goto(BASE + "map.html?lang=en", { waitUntil: "networkidle" });
  ok("lang: workbench in English", (await second.textContent(".slm-panel__head p")).startsWith("Flow workbench") && (await second.textContent(".slm-group legend")) === "Basemap");
  ok("lang: no errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// 6. narrow viewport
{
  for (const path of ["", "chart.html?type=choropleth", "chart.html?type=heatmap", "map.html", "family.html", "cookbook.html", "roadmap.html", "?lang=en", "roadmap.html?lang=en"]) {
  const { ctx, page, errors } = await open(path, { width: 390, height: 844 });
  await page.waitForTimeout(300);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(`mobile 390 ${path}: no horizontal overflow`, overflow <= 1, `${overflow}px`);
  ok(`mobile ${path}: no errors`, errors.length === 0, errors.join(" | "));
  if (path !== "map.html") {
    ok(`mobile ${path || "home"}: language picker inside the viewport`, await page.$eval(".s-langpicker summary", (s) => { const r = s.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth && r.width >= 32; }));
    await page.click(".s-langpicker summary");
    const menuInBounds = await page.$eval(".s-langpicker__menu", (m) => {
      const r = m.getBoundingClientRect();
      const btns = [...m.querySelectorAll("button")].map((b) => b.getBoundingClientRect());
      return r.left >= 8 && r.right <= window.innerWidth - 8 && r.width >= 100 && btns.every((b) => b.left >= 8 && b.right <= window.innerWidth - 8);
    });
    ok(`mobile ${path || "home"}: opened language menu inside the viewport`, menuInBounds);
    await page.click(".s-langpicker summary");
  }
  await ctx.close();
  }
}
await browser.close();
server.close();
console.log(results.join("\n"));
console.log("\nperf " + JSON.stringify(perf));
console.log(bad.length ? `\n${bad.length} FAILED` : "\nALL PASS");
process.exit(bad.length ? 1 : 0);
