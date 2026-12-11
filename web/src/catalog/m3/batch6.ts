/** M3 batch 6: contour, dot density, voronoi, isochrone. Pure data (no library imports). */
import { SAMPLE_POINTS_SRC } from "../../data/m2Data";
import { EU_SITES, ISO_HOURS, ISO_ORIGIN, PAPERS_BY_TYPE } from "../../data/m3Data";
import { b, langControl, themeControl, q, rows, HEADER, hostBlock, FOOTER, SEQ_SCHEMES, CAT_SCHEMES, type ChartApi, type ControlDef } from "../apiKit";
import type { ExampleFn } from "../m2/batch1";

const SAMPLE_NOTE = b(
  "演示数据是示例：城市坐标真实，点是用固定种子在城市附近生成的合成数据，不是真实记录。",
  "Demo data is a sample: city coordinates are real, the points are synthetic (generated with a fixed seed around them), not real records.",
);
const pointsControl = (def: number, max = 6000): ControlDef => ({ key: "points", label: b("点数（示例）", "Points (sample)"), kind: "range", min: 400, max, step: 200, default: def });
const CONTOUR_LEVELS: Record<string, number[]> = {
  "6": [0.1, 0.25, 0.4, 0.55, 0.7, 0.85],
  "4": [0.15, 0.35, 0.6, 0.85],
  "8": [0.05, 0.15, 0.25, 0.35, 0.5, 0.65, 0.8, 0.92],
};
export const contourLevels = (s: string | number | boolean | undefined) => CONTOUR_LEVELS[String(s ?? "6")] ?? CONTOUR_LEVELS["6"];
export const ISO_VIEW = { center: [36.5, 114] as [number, number], zoom: 4.25 };
export const EU_VIEW = { center: [50, 10] as [number, number], zoom: 4 };

export const API_B6: Record<string, ChartApi> = {
  contour: {
    id: "contour",
    layerClass: "ContourLayer",
    view: { center: [30, 40], zoom: 2 },
    fields: [
      { name: "lat / lng", type: "number", required: true, description: b("点的位置", "Point position") },
      { name: "weight", type: "number", required: false, description: b("点的权重，默认 1", "Point weight, default 1") },
    ],
    options: [
      { name: "radius", type: "number", default: "30", description: b("核半径（屏幕像素）；和热力图同一个密度算法", "Kernel radius in screen px; the same density as the heatmap") },
      { name: "thresholds", type: "number[]", default: "[0.1, 0.25, 0.4, 0.55, 0.7, 0.85]", description: b("等值线级别：占最高密度的比例（0–1）", "Levels as shares of the peak density (0–1)") },
      { name: "scheme", type: '"aurora" | "ocean" | "violet" | "ember"', default: '"aurora" (暗) / "ocean" (纸)', description: b("线的单色渐变，内圈更亮", "Sequential line colours, inner levels brighter") },
      { name: "fill", type: "boolean", default: "true", description: b("级别之间淡淡的填色", "Faint bands between levels") },
      { name: "labels", type: "boolean", default: "true", description: b("在每级最长的线上标数值（沿线方向）", "Value label along the longest line of each level") },
      { name: "cell", type: "number", default: "4", description: b("密度网格（像素）", "Density grid, px") },
      { name: "maxDensity", type: "number", default: "frame max", description: b("固定 100% 对应的密度，便于多图比较", "Fix the density of 100 % to compare maps") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "radius", label: b("核半径", "Radius"), kind: "range", min: 14, max: 60, step: 2, default: 30 },
      { key: "levels", label: b("级别", "Levels"), kind: "select", options: [{ value: "4", label: b("4 级", "4 levels") }, { value: "6", label: b("6 级", "6 levels") }, { value: "8", label: b("8 级", "8 levels") }], default: "6" },
      { key: "scheme", label: b("色带", "Scheme"), kind: "select", options: SEQ_SCHEMES, default: "aurora" },
      { key: "fill", label: b("级间填色", "Bands"), kind: "toggle", default: true },
      { key: "labels", label: b("数值标注", "Labels"), kind: "toggle", default: true },
      pointsControl(2400),
    ],
    dataNotes: b(
      `${SAMPLE_NOTE.zh} 等值线由 marching squares 在屏幕密度网格上追踪，线段按网格边精确拼接；级别是占最高密度的比例，所以图例写百分比。缩放时按新的像素网格重算。`,
      `${SAMPLE_NOTE.en} Lines are traced with marching squares on a screen density grid and joined exactly by grid edge; levels are shares of the peak, so the legend shows percentages. Recomputed on the new pixel grid when zooming.`,
    ),
  },
  "dot-density": {
    id: "dot-density",
    layerClass: "DotDensityLayer",
    view: { center: [30, 15], zoom: 2 },
    fields: [
      { name: "code", type: "string | number", required: true, description: b("国家：ISO 两位、三位、数字码或中英文名", "Country: ISO alpha-2 / alpha-3 / numeric, English or Chinese name") },
      { name: "value", type: "number", required: true, description: b("数量（按 1 点 = N 换算成点数）", "Count (turned into dots at 1 dot = N)") },
      { name: "category", type: "string", required: false, description: b("类别：同一国家可以有多行，点按类别着色", "Category: several rows per country colour the dots") },
    ],
    options: [
      { name: "dotValue", type: "number", default: "auto", description: b("1 点代表多少；默认自动取整，使总点数不超过 maxDots", "Units per dot; default a round number keeping dots ≤ maxDots") },
      { name: "maxDots", type: "number", default: "4000", description: b("点数上限（显式 dotValue 也不会超过）", "Dot cap (even with an explicit dotValue)") },
      { name: "radius", type: "number", default: "1.3", description: b("点半径（像素）", "Dot radius, px") },
      { name: "seed", type: "number", default: "1", description: b("随机种子：同一种子每次渲染位置相同", "Seed: the same seed gives the same dots every render") },
      { name: "scheme / categories", type: '"neon" | "soft" / string[]', default: '"neon" / first seen', description: b("类别配色和顺序", "Category colours and order") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "colorBy", label: b("着色", "Colour"), kind: "select", options: [{ value: "category", label: b("按类型", "By type") }, { value: "single", label: b("单色", "Single colour") }], default: "category" },
      { key: "dotValue", label: b("1 点 =", "1 dot ="), kind: "select", options: [{ value: "auto", label: b("自动", "Auto") }, { value: "1", label: b("1 篇", "1 paper") }, { value: "2", label: b("2 篇", "2 papers") }, { value: "5", label: b("5 篇", "5 papers") }], default: "auto" },
      { key: "radius", label: b("点半径", "Dot radius"), kind: "range", min: 0.8, max: 2.4, step: 0.1, default: 1.3 },
      { key: "scheme", label: b("配色", "Scheme"), kind: "select", options: CAT_SCHEMES, default: "neon" },
    ],
    dataNotes: b(
      "演示数据是示例：国家真实，论文数和类型比例是虚构的。点在国家轮廓内按面积均匀随机放置（种子固定，每次渲染一致），不代表真实位置；110m 底图上没有轮廓的小国家（新加坡、香港等）放在小圆盘里。类别在绘制前打乱顺序，避免某种颜色整体压在上面。",
      "Demo data is a sample: real countries, invented papers and type shares. Dots are placed uniformly by area inside each country (fixed seed, identical every render) and are not real locations; small countries without a 110m outline (Singapore, Hong Kong …) use a small disc. Categories are shuffled before drawing so no colour sits entirely on top.",
    ),
  },
  voronoi: {
    id: "voronoi",
    layerClass: "VoronoiLayer",
    view: EU_VIEW,
    fields: [
      { name: "lat / lng", type: "number", required: true, description: b("站点位置", "Site position") },
      { name: "name", type: "string", required: false, description: b("名称（标签、提示框）", "Name (label, tooltip)") },
      { name: "category / value", type: "string / number", required: false, description: b("按类别或数值着色；都没有时用柔和的循环色", "Colour by category or value; soft cycling colours otherwise") },
    ],
    options: [
      { name: "clipToLand", type: "boolean", default: "true", description: b("裁剪到陆地（110m 海岸线）", "Clip to land (110m coastline)") },
      { name: "fillOpacity", type: "number", default: "0.32 / 0.38", description: b("低饱和填色的不透明度（暗 / 纸）", "Low-saturation fill opacity (dark / paper)") },
      { name: "sites / labelMinSize", type: "boolean / number", default: "true / 70", description: b("画站点；格子宽于此值（像素）才写名字", "Draw sites; name cells wider than this, px") },
      { name: "scheme", type: "string", default: '"ocean" / "soft"', description: b("数值用单色渐变，类别用分类配色", "Sequential for values, categorical for categories") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "colorBy", label: b("着色", "Colour"), kind: "select", options: [{ value: "none", label: b("柔和循环色", "Soft cycling") }, { value: "value", label: b("按论文数", "By papers") }, { value: "category", label: b("按机构类型", "By type") }], default: "none" },
      { key: "clipToLand", label: b("裁剪到陆地", "Clip to land"), kind: "toggle", default: true },
      { key: "labels", label: b("站点名", "Names"), kind: "toggle", default: true },
    ],
    dataNotes: b(
      "演示数据是示例：35 个欧洲研究城市的坐标真实，论文数和类型是虚构的。格子在 Web 墨卡托平面里算（半平面裁剪，按数据缓存，平移缩放只重新投影），是“离哪个站点最近”的几何划分，不是真实的服务范围或影响力；跨 180° 经线的格子不处理。",
      "Demo data is a sample: real coordinates of 35 European research cities, invented papers and types. Cells are computed in the Web Mercator plane (half-plane clipping, cached per data; pan and zoom only re-project). They are a geometric “nearest site” partition, not a real service area or influence; cells across the 180° meridian are not handled.",
    ),
  },
  isochrone: {
    id: "isochrone",
    layerClass: "IsochroneLayer",
    view: ISO_VIEW,
    fields: [
      { name: "time", type: "number", required: true, description: b("这一圈的可达时间（单位见 unit）", "Travel time of the band (see unit)") },
      { name: "geometry", type: "GeoJSON Polygon | MultiPolygon", required: true, description: b("预先算好的可达范围（[lng, lat]）", "Pre-computed reachable area ([lng, lat])") },
      { name: "origin", type: "string", required: false, description: b("出发点名称（多个出发点时区分）", "Origin name (to tell several origins apart)") },
    ],
    options: [
      { name: "origins", type: "{lat,lng,name?}[]", default: "[]", description: b("出发点标记", "Origin markers") },
      { name: "unit", type: "string", default: '"分钟" / "min"', description: b("时间单位", "Time unit") },
      { name: "scheme", type: '"aurora" | "ocean" | "violet" | "ember"', default: '"ocean" / "violet"', description: b("单色渐变：内圈最深", "Sequential: innermost darkest") },
      { name: "opacity / outline", type: "number / boolean", default: "0.6 / true", description: b("内圈不透明度；圈线", "Opacity of the inner band; band outlines") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "scheme", label: b("色带", "Scheme"), kind: "select", options: SEQ_SCHEMES, default: "ocean" },
      { key: "opacity", label: b("不透明度", "Opacity"), kind: "range", min: 0.3, max: 0.9, step: 0.05, default: 0.6 },
      { key: "outline", label: b("圈线", "Outlines"), kind: "toggle", default: true },
    ],
    dataNotes: b(
      `演示数据是合成的：从${ISO_ORIGIN.zh}出发沿几条铁路方向拉长的多边形，不是真实的路由结果。图层只负责画预先算好的多边形（例如路由服务返回的 GeoJSON），计算等时圈需要外部路由服务，不在本库范围内。`,
      `Demo data is synthetic: polygons around ${ISO_ORIGIN.en} stretched along a few rail directions, NOT a routing result. The layer only draws pre-computed polygons (e.g. GeoJSON from a routing service); computing isochrones needs an external routing service and is out of scope.`,
    ),
  },
};

const ISO_SRC = `// Sample data: SYNTHETIC polygons (a disc stretched along a few rail directions).
// In a real app, pass the GeoJSON returned by your routing service instead.
const ORIGIN = { lat: ${ISO_ORIGIN.lat}, lng: ${ISO_ORIGIN.lng}, name: "北京" };
const CORRIDORS: [number, number][] = [[160, 0.75], [195, 0.6], [45, 0.45], [235, 0.4], [285, 0.3], [120, 0.25]];
function band(hours: number): number[][] {
  const ring: number[][] = [];
  const r0 = hours * 1.05 * (0.55 + 0.05 * hours);
  for (let k = 0; k <= 72; k++) {
    const th = (k / 72) * 360;
    let gain = 0;
    for (const [bearing, s] of CORRIDORS) {
      const d = Math.abs(((th - bearing + 540) % 360) - 180);
      gain += s * Math.exp(-(d * d) / (2 * 14 * 14));
    }
    const r = r0 * (1 + gain + 0.06 * Math.sin((th * Math.PI) / 30 + hours));
    ring.push([ORIGIN.lng + (r * Math.sin((th * Math.PI) / 180)) / Math.cos((ORIGIN.lat * Math.PI) / 180), ORIGIN.lat + r * Math.cos((th * Math.PI) / 180)]);
  }
  return ring;
}
const data = ${q(ISO_HOURS)}.map((hours) => ({ time: hours, origin: ORIGIN.name, geometry: { type: "Polygon" as const, coordinates: [band(hours)] } }));`;

export const EXAMPLES_B6: Record<string, ExampleFn> = {
  contour: (s, api) => `${HEADER(["ContourLayer"])}
${SAMPLE_POINTS_SRC}

${hostBlock(s, api.view)}

map.addLayer(
  new ContourLayer({
    data: samplePoints(${s.points}), // rows of { lat, lng, weight? }
    radius: ${s.radius}, // kernel radius in screen px
    thresholds: ${q(contourLevels(s.levels))}, // shares of the peak density
    scheme: ${q(s.scheme)}, // "aurora" | "ocean" | "violet" | "ember"
    fill: ${s.fill}, // faint bands between levels
    labels: ${s.labels}, // percentage along the longest line of each level
    title: "引用来源（等密线）",
  }),
);
${FOOTER}`,
  "dot-density": (s, api) => {
    const byType = s.colorBy !== "single";
    return `${HEADER(["DotDensityLayer"])}
// Sample data: real countries, invented paper counts by type.
// One row per (country, type); without types use { code, value } rows.
const papers: [code: string, journal: number, conference: number, preprint: number][] = [
${rows(PAPERS_BY_TYPE, (r) => q(r), PAPERS_BY_TYPE.length)}
];
${
  byType
    ? `const TYPES = ["期刊", "会议", "预印本"];
const data = papers.flatMap(([code, ...counts]) => counts.map((value, i) => ({ code, value, category: TYPES[i] })));`
    : `const data = papers.map(([code, a, b, c]) => ({ code, value: a + b + c }));`
}

${hostBlock(s, api.view)}

map.addLayer(
  new DotDensityLayer({
    data,
${s.dotValue === "auto" ? "    maxDots: 4000, // 1 dot = N is chosen automatically (a round number) under this cap" : `    dotValue: ${s.dotValue}, // 1 dot = ${s.dotValue} papers\n    maxDots: 4000, // hard cap on dots`}
    radius: ${s.radius}, // px
    seed: 1, // fixed seed: the same dots on every render
    scheme: ${q(s.scheme)}, // "neon" | "soft"
    title: "论文分布",
    unit: "篇",
  }),
);
${FOOTER}`;
  },
  voronoi: (s, api) => `${HEADER(["VoronoiLayer"])}
// Sample data: real city coordinates, invented paper counts.
const sites = [
${rows(EU_SITES, ([name, lat, lng, papers, type]) => `{ name: ${q(name)}, lat: ${lat}, lng: ${lng}, ${s.colorBy === "value" ? `value: ${papers}` : s.colorBy === "category" ? `category: ${q(type)}` : `papers: ${papers}`} }`, EU_SITES.length)}
];

${hostBlock(s, api.view)}

map.addLayer(
  new VoronoiLayer({
    data: sites,
    clipToLand: ${s.clipToLand}, // cut cells at the coastline
    labelMinSize: ${s.labels ? 56 : 0}, // name cells wider than this (px); 0 = no names
    title: ${q(s.colorBy === "value" ? "论文数" : s.colorBy === "category" ? "机构类型" : "最近的机构")},
  }),
);
${FOOTER}`,
  isochrone: (s, api) => `${HEADER(["IsochroneLayer"])}
${ISO_SRC}

${hostBlock(s, api.view)}

map.addLayer(
  new IsochroneLayer({
    data, // [{ time, geometry: GeoJSON Polygon | MultiPolygon, origin? }]
    origins: [ORIGIN],
    unit: "小时",
    scheme: ${q(s.scheme)}, // innermost band darkest
    opacity: ${s.opacity},
    outline: ${s.outline},
    title: "铁路可达时间（示例）",
  }),
);
${FOOTER}`,
};
