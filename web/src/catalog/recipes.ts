/**
 * Cookbook (使用示例集): task-oriented recipes that combine layers and host
 * features. Pure strings like api.ts, so catalog.json, llms.txt and the
 * strict-TypeScript example test all read them.
 */
import { COUNTRY_PAPERS, INSTITUTIONS } from "../data/demoData";

export interface Recipe {
  id: string;
  title: { zh: string; en: string };
  /** The task, in one or two sentences. */
  problem: { zh: string; en: string };
  /** Chart types used (ids). */
  charts: string[];
  /** Complete TypeScript example. */
  code: string;
}

const q = (v: unknown) => JSON.stringify(v);
const countries = (n: number) => COUNTRY_PAPERS.slice(0, n).map(([code, value]) => `  { code: ${q(code)}, value: ${value} },`).join("\n");
const institutions = (n: number) => INSTITUTIONS.slice(0, n).map(([name, lat, lng, value, type]) => `  { name: ${q(name)}, lat: ${lat}, lng: ${lng}, value: ${value}, category: ${q(type)} },`).join("\n");

const HTML = `// HTML: <div id="map" style="height: 480px"></div>`;

export const RECIPES: Recipe[] = [
  {
    id: "scholar-map",
    title: { zh: "学者合作地图：国家着色 + 机构圆 + 标签", en: "A scholar's collaboration map: countries, institutions, labels" },
    problem: {
      zh: "同一张图上既要看各国合作论文数，又要看具体机构的规模，机构名不能互相压住。",
      en: "Show papers per country and the size of each institution on one map, with institution names that never overlap.",
    },
    charts: ["choropleth", "proportional", "labels"],
    code: `${HTML}
import { SuperlightMap, ChoroplethLayer, ProportionalLayer } from "superlight-map";
import "superlight-map/style.css";

const countries = [
${countries(16)}
];
const institutions = [
${institutions(10)}
];

const map = new SuperlightMap(document.getElementById("map")!, {
  theme: "hologram",
  center: [30, 20],
  zoom: 2,
  legend: "bottom-left",
  lang: "zh",
});
// Bottom first: areas, then symbols. Each layer adds its own legend block.
map.addLayer(new ChoroplethLayer({ data: countries, title: "合作论文数", unit: "篇", scheme: "ocean", classes: 5, method: "quantile" }));
map.addLayer(
  new ProportionalLayer({
    data: institutions,
    title: "机构论文数",
    unit: "篇",
    maxRadius: 24,
    labels: true, // the largest names, placed without collisions
    maxLabels: 8,
  }),
);
`,
  },
  {
    id: "paper-figure",
    title: { zh: "论文插图：素纸主题导出高清 PNG", en: "A paper figure: high-resolution PNG on the paper theme" },
    problem: {
      zh: "投稿需要白底、灰度打印也能分辨的地图，分辨率至少 3 倍。（SVG、PDF 导出本阶段不提供。）",
      en: "A journal wants a white-background map that survives greyscale printing, at 3× resolution. (SVG and PDF export are not available in this phase.)",
    },
    charts: ["choropleth"],
    code: `${HTML}
import { SuperlightMap, ChoroplethLayer } from "superlight-map";
import "superlight-map/style.css";

const map = new SuperlightMap(document.getElementById("map")!, {
  theme: "paper", // light, no glow; lightness steps survive greyscale
  center: [30, 15],
  zoom: 2,
  legend: "bottom-left",
  lang: "en",
});
map.addLayer(
  new ChoroplethLayer({
    data: [
${countries(14).replace(/^/gm, "    ")}
    ],
    title: "Co-authored papers",
    unit: "",
    scheme: "ember",
    classes: 5,
    method: "jenks",
  }),
);

document.querySelector("#download")?.addEventListener("click", () => {
  void map.downloadPNG("figure-1.png", { scale: 3, legend: true, attribution: true });
});
`,
  },
  {
    id: "node-png",
    title: { zh: "在 Node 里批量出图（不需要浏览器）", en: "Batch images in Node (no browser)" },
    problem: {
      zh: "每周自动生成一张地图放进报告。renderStill 不依赖 DOM 和 Leaflet，配合 @napi-rs/canvas 就能在服务器上出 PNG。",
      en: "Generate a map for a weekly report automatically. renderStill needs no DOM or Leaflet; with @napi-rs/canvas it makes PNGs on a server.",
    },
    charts: ["choropleth"],
    code: `// Node 20+: npm i superlight-map @napi-rs/canvas
import { writeFileSync } from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import { renderStill, ChoroplethLayer } from "superlight-map";

const canvas = createCanvas(1200, 640);
const result = renderStill(canvas, {
  width: 1200,
  height: 640,
  pixelRatio: 1,
  theme: "nightfall",
  layers: [
    new ChoroplethLayer({
      data: [
${countries(12).replace(/^/gm, "      ")}
      ],
      title: "Papers",
      unit: "",
      scheme: "violet",
      classes: 5,
      method: "quantile",
    }),
  ],
  legend: true,
  attribution: true,
  lang: "en",
});
writeFileSync("weekly.png", canvas.toBuffer("image/png"));
console.log(\`painted in \${result.ms.toFixed(1)} ms\`);
`,
  },
  {
    id: "linked-list",
    title: { zh: "地图和列表互相高亮", en: "Map and list highlight each other" },
    problem: {
      zh: "旁边有一张机构排行表：悬停表格行时地图上对应的圆高亮，悬停地图时表格行高亮。",
      en: "A ranking table sits beside the map: hovering a row highlights the circle, hovering the map highlights the row.",
    },
    charts: ["proportional", "tooltip"],
    code: `// HTML: <div id="map" style="height: 480px"></div><ol id="list"></ol>
import { SuperlightMap, ProportionalLayer } from "superlight-map";
import "superlight-map/style.css";

const institutions = [
${institutions(8)}
];
const list = document.getElementById("list")!;
const layer = new ProportionalLayer({
  id: "inst",
  data: institutions.map((d, i) => ({ ...d, id: String(i) })), // ids become hit keys
  title: "论文数",
  unit: "篇",
  maxRadius: 26,
  labels: false,
});
const map = new SuperlightMap(document.getElementById("map")!, {
  theme: "hologram",
  center: [35, 20],
  zoom: 2,
  legend: "bottom-left",
  lang: "zh",
  onHover: (hit) => {
    for (const li of list.querySelectorAll("li")) li.classList.toggle("is-hot", hit?.key === li.dataset.key);
  },
});
map.addLayer(layer);
institutions.forEach((d, i) => {
  const li = document.createElement("li");
  li.dataset.key = String(i);
  li.textContent = \`\${d.name} · \${d.value}\`;
  li.addEventListener("mouseenter", () => map.setHighlight("inst", String(i)));
  li.addEventListener("mouseleave", () => map.setHighlight("inst", null));
  list.append(li);
});
`,
  },
  {
    id: "bilingual",
    title: { zh: "中英双语切换", en: "Switch between Chinese and English" },
    problem: {
      zh: "页面有语言开关：图例标题、无数据说明、数值格式（万 / k）跟着切换。",
      en: "The page has a language switch: legend titles, the no-data label and number formats (万 / k) follow it.",
    },
    charts: ["choropleth", "legend"],
    code: `${HTML}
import { SuperlightMap, ChoroplethLayer, type Lang } from "superlight-map";
import "superlight-map/style.css";

const data = [
${countries(12)}
];
const titles: Record<Lang, { title: string; unit: string }> = {
  zh: { title: "合作论文数", unit: "篇" },
  en: { title: "Co-authored papers", unit: "" },
};
const layer = new ChoroplethLayer({ data, ...titles.zh, scheme: "aurora", classes: 5, method: "quantile" });
const map = new SuperlightMap(document.getElementById("map")!, {
  theme: "nightfall",
  center: [30, 15],
  zoom: 2,
  legend: "bottom-left",
  lang: "zh",
  layers: [layer],
});

export function switchLanguage(lang: Lang): void {
  layer.setOptions(titles[lang]); // legend title and unit
  map.setLang(lang); // built-in strings: 无数据 / No data, 万 / k
}
`,
  },
  {
    id: "custom-theme",
    title: { zh: "做一套品牌主题", en: "Make a brand theme" },
    problem: {
      zh: "在素纸主题上换成机构的品牌色：海面、陆地和强调色改掉，图例、提示框和色带自动跟随。",
      en: "Start from the paper theme and apply brand colours to sea, land and accent; legends, tooltips and ramps follow.",
    },
    charts: ["proportional"],
    code: `${HTML}
import { SuperlightMap, ProportionalLayer, PAPER_THEME, type MapTheme } from "superlight-map";
import "superlight-map/style.css";

const brand: MapTheme = {
  ...PAPER_THEME,
  id: "brand",
  label: "品牌",
  title: "品牌 · Brand",
  basemap: { ...PAPER_THEME.basemap, sea: "#eef3f7", land: "#dfe6ec", border: "#c4ced8" },
  base: { ...PAPER_THEME.base!, accent: "#7a1f3d", ink: "#1d2a36" },
};

const map = new SuperlightMap(document.getElementById("map")!, {
  theme: brand,
  center: [35, 15],
  zoom: 2,
  legend: "bottom-left",
  lang: "en",
});
map.addLayer(
  new ProportionalLayer({
    data: [
${institutions(10).replace(/^/gm, "    ")}
    ],
    title: "Papers",
    unit: "",
    color: "#7a1f3d",
    maxRadius: 24,
    labels: true,
  }),
);
`,
  },
  {
    id: "dirty-codes",
    title: { zh: "处理不干净的国家代码", en: "Handle messy country codes" },
    problem: {
      zh: "数据里混着 CN、CHN、156、“United Kingdom”，还有拼错的。小国家（新加坡、香港）也要能看见。",
      en: "The data mixes CN, CHN, 156, “United Kingdom” and typos. Small places such as Singapore and Hong Kong must stay visible.",
    },
    charts: ["choropleth"],
    code: `${HTML}
import { SuperlightMap, ChoroplethLayer } from "superlight-map";
import "superlight-map/style.css";

const layer = new ChoroplethLayer({
  data: [
    { code: "CN", value: 960 }, // alpha-2
    { code: "USA", value: 1180 }, // alpha-3
    { code: 276, value: 470 }, // numeric (Germany)
    { code: "United Kingdom", value: 640 }, // English name
    { code: "SG", value: 150 }, // no outline at 110m: drawn as a dot
    { code: "HK", value: 120 }, // dot
    { code: "Untied Kingdom", value: 3 }, // typo: reported, not guessed
  ],
  title: "Papers",
  unit: "",
  scheme: "aurora",
  classes: 4,
  method: "quantile",
  smallCountryDots: true,
});
new SuperlightMap(document.getElementById("map")!, { theme: "hologram", center: [30, 20], zoom: 2, legend: "bottom-left", lang: "en", layers: [layer] });

const unknown = layer.unmatched();
if (unknown.length) console.warn("Unknown country codes:", unknown); // ["Untied Kingdom"]
`,
  },
  {
    id: "flows-over-areas",
    title: { zh: "在国家着色上叠加机构流向（MapView）", en: "Institution flows over coloured countries (MapView)" },
    problem: {
      zh: "已经在用 MapView 画合作网络，想在下面加一层国家着色，又不改原有代码。",
      en: "You already draw a collaboration network with MapView and want countries coloured underneath without rewriting it.",
    },
    charts: ["flows", "choropleth"],
    code: `${HTML}
import { MapView, ChoroplethLayer, type FlowNetwork } from "superlight-map";
import "superlight-map/style.css";

const network: FlowNetwork = {
  nodes: [
    { id: "ox", name: "University of Oxford", lat: 51.754, lng: -1.254, weight: 120, role: "home" },
    { id: "mit", name: "MIT", lat: 42.36, lng: -71.094, weight: 40, role: "collaborator" },
    { id: "pku", name: "Peking University", lat: 39.986, lng: 116.306, weight: 36, role: "collaborator" },
    { id: "nus", name: "National University of Singapore", lat: 1.296, lng: 103.776, weight: 22, role: "citation" },
  ],
  edges: [
    { from: "ox", to: "mit", kind: "collaboration", weight: 18 },
    { from: "ox", to: "pku", kind: "collaboration", weight: 12 },
    { from: "nus", to: "ox", kind: "citation", weight: 9 },
  ],
};

const view = new MapView(document.getElementById("map")!, { theme: "hologram", network, lineStyle: "cartographic", palette: "mint-sky" });
// The network always stays on top; added layers go underneath it.
view.addLayer(
  new ChoroplethLayer({
    data: [
      { code: "GB", value: 120 },
      { code: "US", value: 40 },
      { code: "CN", value: 36 },
      { code: "SG", value: 22 },
    ],
    title: "合作论文数",
    unit: "篇",
    scheme: "ocean",
    classes: 4,
    method: "quantile",
  }),
);
`,
  },
];
