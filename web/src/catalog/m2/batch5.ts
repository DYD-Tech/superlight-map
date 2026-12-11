/** M2 batch 5: projections, globe, scrollytelling. Pure data (no library imports). */
import { COUNTRY_PAPERS, INSTITUTIONS } from "../../data/demoData";
import { PAPER_FLOWS } from "../../data/m2Data";
import { STORY_STEPS } from "../../data/m2Data4";
import { b, q, rows, FOOTER, SEQ_SCHEMES, themeControl, langControl, WORLD, type ChartApi } from "../apiKit";
import type { ExampleFn } from "./batch1";

const PROJ_OPTIONS = [
  { value: "equal-earth", label: b("等积地球（Equal Earth）", "Equal Earth") },
  { value: "robinson", label: b("罗宾森（Robinson）", "Robinson") },
  { value: "orthographic", label: b("正射（地球）", "Orthographic (globe)") },
  { value: "mercator", label: b("Web 墨卡托", "Web Mercator") },
];
/** Central meridian presets of the projections demo (flat projections only). */
const MERIDIAN_OPTIONS = [
  { value: "0", label: b("0° 格林尼治", "0° Greenwich") },
  { value: "105", label: b("105°E 中国居中", "105°E China-centred") },
  { value: "150", label: b("150°E 太平洋居中", "150°E Pacific-centred") },
];
const inst = (name: string) => INSTITUTIONS.find((i) => i[0] === name)!;
const HEAD = (classes: string[], el = "map") => `// Superlight Map example: complete and self-contained.
// HTML: <div id="${el}" style="height: 480px"></div>
import { ${classes.join(", ")} } from "superlight-map";
import "superlight-map/style.css";
`;

export const API_B5: Record<string, ChartApi> = {
  projections: {
    id: "projections",
    layerClass: "ProjectedMap",
    view: WORLD,
    fields: [
      { name: "projection.id", type: '"equal-earth" | "robinson" | "orthographic" | "mercator"', required: true, description: b("投影", "Projection") },
      { name: "projection.rotate", type: "[lng, lat]", required: false, description: b("只用于正射：地球正中的点", "Orthographic only: the point at the centre") },
      { name: "projection.centralMeridian", type: "number", required: false, description: b("等积地球、罗宾森、墨卡托：地图正中的经度，默认 0；105 让中国居中，150 让太平洋居中。跨过新接缝（中央经线 ±180°）的国家会被切开，分在两侧边缘", "Equal Earth, Robinson, Mercator: longitude at the centre, default 0; 105 centres China, 150 the Pacific. Countries crossing the new seam (central meridian ± 180°) are cut and shown on both edges") },
      { name: "layers", type: "Layer[]", required: true, description: b("和 Leaflet 引擎相同的图层对象（图层只依赖 project）", "The same layer objects as on the Leaflet engine (layers only use project)") },
    ],
    options: [
      { name: "zoom", type: "number", default: "1", description: b("在铺满世界的比例上再放大（0.6–8）", "Scale over the fitted world (0.6–8)") },
      { name: "graticule", type: "boolean", default: "true", description: b("每 30° 的经纬网", "30° graticule") },
      { name: "legend / tooltip / lang / theme", type: "-", default: "-", description: b("和 SuperlightMap 一样", "As on SuperlightMap") },
      { name: "renderProjected(canvas, …)", type: "function", default: "-", description: b("同样的画面画成静态图（缩略图、导出、Node）", "The same frame as a still (thumbnails, export, Node)") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "projection", label: b("投影", "Projection"), kind: "select", options: PROJ_OPTIONS, default: "equal-earth" },
      { key: "meridian", label: b("中央经线（平面投影）", "Central meridian (flat)"), kind: "select", options: MERIDIAN_OPTIONS, default: "0" },
      { key: "layer", label: b("图层", "Layer"), kind: "select", options: [{ value: "choropleth", label: b("分级统计", "Choropleth") }, { value: "proportional", label: b("比例圆", "Bubbles") }], default: "choropleth" },
      { key: "scheme", label: b("配色", "Scheme"), kind: "select", options: SEQ_SCHEMES, default: "aurora" },
    ],
    dataNotes: b(
      "演示数据是示例（各国合作论文数是虚构的）。比较面积时用等积投影（Equal Earth）：墨卡托会把高纬度国家放大好几倍，格陵兰看起来和非洲差不多大。等积地球、罗宾森和墨卡托可以换中央经线（格林尼治、105°E 中国居中、150°E 太平洋居中）：跨过接缝的国家（如中央经线 105°E 时的加拿大、美国，150°E 时的格陵兰）会在经纬度上切开，分画在左右两侧，不会横穿全图；正射投影可以拖动旋转。拖动平移、滚轮或 +/- 缩放、方向键移动。",
      "Demo data is a sample (invented papers by country). Compare areas on an equal-area projection (Equal Earth): Mercator inflates high latitudes several times, so Greenland looks as big as Africa. Equal Earth, Robinson and Mercator can change the central meridian (Greenwich, 105°E China-centred, 150°E Pacific-centred): countries crossing the seam (Canada and the USA at 105°E, Greenland at 150°E) are cut in longitude and drawn on both edges instead of across the map; the orthographic globe rotates by dragging. Drag to pan, wheel or +/- to zoom, arrow keys to move.",
    ),
  },
  globe: {
    id: "globe",
    layerClass: "GlobeArcsLayer",
    view: WORLD,
    fields: [
      { name: "from / to", type: "Place", required: true, description: b("国家代码或名称（质心），或 { lat, lng, name }", "Country code or name (centroid), or { lat, lng, name }") },
      { name: "value", type: "number", required: false, description: b("线宽（√ 缩放）", "Width (sqrt scale)") },
      { name: "name", type: "string", required: false, description: b("提示框标题", "Tooltip title") },
    ],
    options: [
      { name: "lift", type: "number", default: "0.35", description: b("弧线抬升高度（相对弧长）", "Arc height, relative to its length") },
      { name: "backAlpha", type: "number", default: "0.14", description: b("背面线条的透明度（0 = 隐藏）", "Opacity of the far side (0 hides it)") },
      { name: "maxWidth", type: "number", default: "3.2", description: b("最粗线宽", "Widest arc in px") },
      { name: "animate", type: "boolean", default: "true", description: b("沿线移动的光点（减少动态效果时关闭）", "Moving light along arcs (off with reduced motion)") },
      { name: "ProjectedMap: autoRotate", type: "number", default: "0", description: b("每秒自动旋转的度数；拖动或减少动态效果时停", "Degrees per second; stops while dragging or with reduced motion") },
      { name: "ProjectedMap: projection.rotate", type: "[lng, lat]", default: "[0, 0]", description: b("初始朝向", "Initial centre") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "autoRotate", label: b("自动旋转（度/秒）", "Auto-rotate (°/s)"), kind: "range", min: 0, max: 30, step: 2, default: 8 },
      { key: "lift", label: b("弧线高度", "Arc lift"), kind: "range", min: 0, max: 0.8, step: 0.05, default: 0.35 },
      { key: "backAlpha", label: b("背面透明度", "Far side opacity"), kind: "range", min: 0, max: 0.4, step: 0.02, default: 0.14 },
    ],
    dataNotes: b(
      "演示数据是示例：机构和坐标真实，合作论文数是虚构的。Canvas 2D 绘制的正射投影，不需要 WebGL。背面的弧线淡化；拖动旋转，方向键也可以；减少动态效果时不自动旋转，也没有光点。",
      "Demo data is a sample: real institutions and coordinates, invented paper counts. An orthographic globe on Canvas 2D, no WebGL. Arcs behind the globe fade; drag or use arrow keys to rotate; with reduced motion there is no auto-rotation and no moving light.",
    ),
  },
  scrollytelling: {
    id: "scrollytelling",
    layerClass: "Scrollytelling",
    view: WORLD,
    fields: [
      { name: "steps[].text / title", type: "string", required: true, description: b("卡片文字（空行分段）和标题", "Card text (blank line = new paragraph) and title") },
      { name: "steps[].view", type: "{ center, zoom }", required: false, description: b("这一步地图去哪里（或 bounds）", "Where the map goes (or bounds)") },
      { name: "steps[].layers", type: "() => Layer[]", required: false, description: b("这一步显示的图层（替换上一步的）", "Layers of this step (replacing the previous step's)") },
      { name: "steps[].enter", type: "(map) => void", required: false, description: b("其他动作，例如高亮某一项", "Anything else, e.g. highlight an item") },
    ],
    options: [
      { name: "map", type: "SuperlightMapOptions", default: "{}", description: b("里面那张地图的选项（主题、语言…）", "Options of the map inside (theme, lang …)") },
      { name: "root", type: "HTMLElement | null", default: "null", description: b("在某个元素里滚动时传它；默认整页滚动", "The scroll container when scrolling inside an element; default the page") },
      { name: "layout", type: '"overlay" | "side"', default: '"overlay"', description: b("卡片在地图上，或在左边；手机上总在地图上", "Cards over the map or at the left; phones always overlay") },
      { name: "flyDuration", type: "number", default: "1.2", description: b("飞行秒数；减少动态效果时直接跳转", "Fly seconds; jumps with reduced motion") },
      { name: "onStep(i, step)", type: "function", default: "-", description: b("切换步骤时调用", "Called on each step") },
      { name: "--slm-story-h", type: "CSS", default: "100vh", description: b("地图舞台的高度（在元素里滚动时设成元素高度）", "Height of the sticky stage (set to the container's height inside an element)") },
    ],
    controls: [themeControl, { key: "layout", label: b("卡片位置", "Cards"), kind: "select", options: [{ value: "overlay", label: b("右侧（叠在地图上）", "Right (over the map)") }, { value: "side", label: b("左侧", "Left") }], default: "overlay" }],
    dataNotes: b(
      "示例叙事，数据是示例（机构和坐标真实，数值虚构）。在演示框里滚动：地图固定，卡片滚过，每一步声明视角和图层。键盘：Tab 到卡片，↑ ↓ 换步；减少动态效果时地图直接跳转。",
      "An illustrative narrative over sample data (real institutions and coordinates, invented values). Scroll inside the demo: the map stays, cards scroll past, each step declares its view and layers. Keyboard: Tab to a card, ↑ ↓ change steps; with reduced motion the map jumps.",
    ),
  },
};

export const EXAMPLES_B5: Record<string, ExampleFn> = {
  projections: (s) => `${HEAD(["ProjectedMap", s.layer === "proportional" ? "ProportionalLayer" : "ChoroplethLayer"])}
// Sample data: invented co-authored papers by country.
const data = [
${rows(COUNTRY_PAPERS, ([code, value]) => `{ code: ${q(code)}, value: ${value} }`, COUNTRY_PAPERS.length)}
];

const map = new ProjectedMap(document.getElementById("map")!, {
  projection: { id: ${q(s.projection)}${s.projection === "orthographic" ? ", rotate: [20, 25]" : `, centralMeridian: ${Number(s.meridian ?? 0)}`} }, // "equal-earth" (equal-area) | "robinson" | "orthographic" | "mercator"${s.projection === "orthographic" ? "" : "; centralMeridian: 0 Greenwich, 105 China, 150 Pacific"}
  theme: ${q(s.theme ?? "hologram")},
  legend: ${q(s.legend ?? "bottom-left")},
  lang: "zh",
  layers: [
    ${
      s.layer === "proportional"
        ? `new ProportionalLayer({
      data: [
${rows(INSTITUTIONS, ([name, lat, lng, v]) => `        { name: ${q(name)}, lat: ${lat}, lng: ${lng}, value: ${v} }`, INSTITUTIONS.length).replace(/^ {2}/gm, "")}
      ],
      maxRadius: 22,
      labels: false,
      title: "论文数",
      unit: "篇",
    })`
        : `new ChoroplethLayer({ data, scheme: ${q(s.scheme)}, classes: 5, method: "quantile", title: "合作论文数", unit: "篇" })`
    },
  ],
});
// Switch later: map.setProjection({ id: "robinson" }); map.setCentralMeridian(150); PNG: await map.downloadPNG("map.png");
void data;
void map;
`,
  globe: (s) => `${HEAD(["ProjectedMap", "GlobeArcsLayer"])}
// Sample data: real institutions, invented paper counts.
const arcs = [
${rows(PAPER_FLOWS, ([f, t, v]) => {
  const A = inst(f);
  const B = inst(t);
  return `{ from: { lat: ${A[1]}, lng: ${A[2]}, name: ${q(f)} }, to: { lat: ${B[1]}, lng: ${B[2]}, name: ${q(t)} }, value: ${v} }`;
}, PAPER_FLOWS.length)}
];

const globe = new ProjectedMap(document.getElementById("map")!, {
  projection: { id: "orthographic", rotate: [20, 28] }, // [lng, lat] at the centre
  zoom: 0.84, // leave room for lifted arcs
  autoRotate: ${s.autoRotate}, // degrees per second; 0 = off (always off with reduced motion)
  theme: ${q(s.theme ?? "hologram")},
  legend: ${q(s.legend ?? "bottom-left")},
  lang: "zh",
  layers: [
    new GlobeArcsLayer({
      data: arcs,
      lift: ${s.lift}, // arc height relative to its length
      backAlpha: ${s.backAlpha}, // far side opacity
      maxWidth: 3.2,
      title: "合作论文",
      unit: "篇",
    }),
  ],
});
// Face a place: globe.setRotate([116, 40]); stop: globe.setAutoRotate(0);
void globe;
`,
  scrollytelling: (s) => `${HEAD(["Scrollytelling", "ProportionalLayer", "OdFlowsLayer", "ChoroplethLayer"], "story")}
// The page scrolls; the map stays (sticky) while the cards pass. Sample data.
const institutions = [
${rows(INSTITUTIONS, ([name, lat, lng, v]) => `{ id: ${q(name)}, name: ${q(name)}, lat: ${lat}, lng: ${lng}, value: ${v} }`, INSTITUTIONS.length)}
];
const countries = [
${rows(COUNTRY_PAPERS, ([code, value]) => `{ code: ${q(code)}, value: ${value} }`, COUNTRY_PAPERS.length)}
];
const moves = [
  { origin: "GB", dest: "US", value: 120 }, { origin: "US", dest: "GB", value: 95 }, { origin: "CN", dest: "US", value: 140 },
  { origin: "DE", dest: "CH", value: 60 }, { origin: "IN", dest: "US", value: 110 }, { origin: "US", dest: "CA", value: 70 },
];
const points = () => new ProportionalLayer({ id: "points", data: institutions, maxRadius: 22, labels: false, title: "论文数", unit: "篇" });

const story = new Scrollytelling(document.getElementById("story")!, {
  map: { theme: ${q(s.theme ?? "hologram")}, lang: "zh" },
  layout: ${q(s.layout)}, // "overlay" | "side" (phones always overlay)
  flyDuration: 1.2, // 0 with reduced motion
  steps: [
${STORY_STEPS.map(
  (st) => `    {
      title: ${q(st.title[0])},
      text: ${q(st.text[0])},
      view: { center: ${q(st.view.center)}, zoom: ${st.view.zoom} },
      layers: () => [${st.show === "points" ? "points()" : st.show === "flows" ? 'new OdFlowsLayer({ data: moves, top: 6, title: "研究人员流动", unit: "人" })' : st.show === "choropleth" ? 'new ChoroplethLayer({ data: countries, scheme: "aurora", title: "合作论文数", unit: "篇" })' : 'new ChoroplethLayer({ data: countries, scheme: "aurora", title: "合作论文数", unit: "篇" }), points()'}],${st.highlight ? `\n      enter: (map) => map.setHighlight("points", ${q(st.highlight)}),` : ""}
    },`,
).join("\n")}
  ],
});
void story;
${FOOTER.replace("map.downloadPNG", "story.map.downloadPNG")}`,
};
