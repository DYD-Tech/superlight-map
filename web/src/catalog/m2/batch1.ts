/** M2 batch 1: cluster, pulse, heatmap, hexbin, grid, chart-marker. Pure data (no library imports). */
import { LIVE_EVENTS, OUTPUT_MIX, OUTPUT_PARTS, SAMPLE_POINTS_SRC } from "../../data/m2Data";
import { b, langControl, themeControl, WORLD, q, rows, HEADER, hostBlock, FOOTER, SEQ_SCHEMES, CAT_SCHEMES, type ChartApi, type ControlDef } from "../apiKit";

import type { ExampleFn } from "../apiKit";
export type { ExampleFn };

const SAMPLE_NOTE = b(
  "演示数据是示例：城市坐标真实，点是用固定种子在城市附近生成的合成数据，不是真实记录。",
  "Demo data is a sample: city coordinates are real, the points are synthetic (generated with a fixed seed around them), not real records.",
);
const pointsControl = (def: number, max = 4000): ControlDef => ({ key: "points", label: b("点数（示例）", "Points (sample)"), kind: "range", min: 200, max, step: 200, default: def });
const latLngFields = [
  { name: "lat", type: "number", required: true, description: b("纬度", "Latitude") },
  { name: "lng", type: "number", required: true, description: b("经度", "Longitude") },
];
const binMethod: ControlDef = {
  key: "method",
  label: b("分类方法", "Method"),
  kind: "select",
  options: [
    { value: "quantile", label: b("分位数", "Quantile") },
    { value: "equal", label: b("等距", "Equal interval") },
    { value: "jenks", label: b("自然断点", "Natural breaks") },
  ],
  default: "quantile",
};
const binApi = (id: "hexbin" | "grid"): ChartApi => ({
  id,
  layerClass: "HexbinLayer",
  view: WORLD,
  fields: [...latLngFields, { name: "weight", type: "number", required: false, description: b("aggregate 为 sum 时累加它，否则每点算 1", "Summed when aggregate is sum; otherwise each point counts 1") }, { name: "name", type: "string", required: false, description: b("提示框里列出格子里的前几个名字", "First few names are listed in the tooltip") }],
  options: [
    { name: "shape", type: '"hex" | "square"', default: id === "grid" ? '"square"' : '"hex"', description: b("六边形或方格；方格图就是 shape: \"square\"", 'Hexagons or squares; the grid chart is shape: "square"') },
    { name: "size", type: "number", default: id === "grid" ? "12" : "18", description: b("格子大小（屏幕像素）；格子锚定在经纬度 0,0，平移不动，缩放时整档重算", "Cell size in screen px; anchored at 0°,0° so cells stay put while panning and rebin per zoom level") },
    { name: "aggregate", type: '"count" | "sum"', default: '"count"', description: b("数点数还是累加 weight", "Count points or sum weight") },
    { name: "scheme", type: '"aurora" | "ocean" | "violet" | "ember"', default: '"aurora"', description: b("单色渐变色带", "Sequential scheme") },
    { name: "classes", type: "number (3–7)", default: "5", description: b("分几类（分段色阶，不是连续色带）", "Number of classes (stepped, not continuous)") },
    { name: "method", type: '"quantile" | "equal" | "jenks"', default: '"quantile"', description: b("分类方法", "Classification method") },
    { name: "gap", type: "number", default: "1", description: b("格子间隙（像素）", "Gap between cells, px") },
    { name: "title / unit", type: "string", default: '"每格点数" / ""', description: b("图例标题和单位", "Legend title and unit") },
  ],
  controls: [
    themeControl,
    langControl,
    { key: "size", label: b("格子大小", "Cell size"), kind: "range", min: 8, max: 40, step: 2, default: id === "grid" ? 12 : 16 },
    { key: "scheme", label: b("色带", "Scheme"), kind: "select", options: SEQ_SCHEMES, default: id === "grid" ? "ocean" : "aurora" },
    { key: "classes", label: b("分类数", "Classes"), kind: "range", min: 3, max: 7, step: 1, default: 5 },
    binMethod,
    { key: "aggregate", label: b("聚合", "Aggregate"), kind: "select", options: [{ value: "count", label: b("点数", "Count") }, { value: "sum", label: b("weight 之和", "Sum of weight") }], default: "count" },
    pointsControl(1600),
  ],
  dataNotes: b(
    `${SAMPLE_NOTE.zh} 分箱在屏幕像素里做，所以格子大小看起来始终一样；放大后同一批点分到更多、更小的地理范围。`,
    `${SAMPLE_NOTE.en} Binning happens in screen pixels, so cells always look the same size; zooming in spreads the same points over more, smaller areas.`,
  ),
});

export const API_B1: Record<string, ChartApi> = {
  cluster: {
    id: "cluster",
    layerClass: "ClusterLayer",
    view: WORLD,
    fields: [...latLngFields, { name: "name", type: "string", required: false, description: b("单点的标题；聚合时列出前几个", "Title of single points; clusters list the first few") }, { name: "weight", type: "number", required: false, description: b("sumWeight 为 true 时数字圆显示 weight 之和", "With sumWeight, the circle shows the sum of weights") }],
    options: [
      { name: "cellSize", type: "number", default: "64", description: b("网格大小（屏幕像素）：比它更近的点会合并", "Grid size in screen px: points closer than about this merge") },
      { name: "minPoints", type: "number", default: "2", description: b("少于这个数的格子画成单点", "Cells with fewer points are drawn as single points") },
      { name: "maxRadius", type: "number", default: "26", description: b("最大数字圆半径（像素），面积按 √ 缩放", "Radius of the largest cluster in px (sqrt scale)") },
      { name: "sumWeight", type: "boolean", default: "false", description: b("数字显示 weight 之和而不是点数", "Show the sum of weights instead of the count") },
      { name: "transition", type: "number", default: "350", description: b("缩放后拆分/合并动画的时长（毫秒），0 关闭；系统开启“减少动态效果”时和静态图里不播放", "Split/merge animation after a zoom, in ms; 0 turns it off; skipped under prefers-reduced-motion and in still images") },
      { name: "color / scheme", type: "string", default: "theme", description: b("颜色；默认取主题分类色的第一个", "Colour; default is the theme's first categorical colour") },
      { name: "title / unit", type: "string", default: '"聚合"', description: b("图例和提示框的字段名", "Legend and tooltip label") },
    ],
    controls: [themeControl, langControl, { key: "cellSize", label: b("网格大小", "Cell size"), kind: "range", min: 32, max: 120, step: 8, default: 64 }, { key: "sumWeight", label: b("累加 weight", "Sum weights"), kind: "toggle", default: false }, pointsControl(800)],
    dataNotes: b(
      `${SAMPLE_NOTE.zh} 聚合不依赖第三方库：在世界像素坐标里按网格分组（锚定在经纬度 0,0，平移时不变），再合并离得太近的组。点击数字圆放大到这一组；缩放后，新的组从原来的数字圆里分出来（或飞进合并后的圆），约 0.35 秒，系统开启“减少动态效果”时直接跳到结果。`,
      `${SAMPLE_NOTE.en} No third-party dependency: points are grouped on a grid in world pixels (anchored at 0°,0°, stable while panning), then groups that ended up too close merge. Click a cluster to zoom into it; after a zoom, new groups split out of their parent circle (or glide into the merged one) over about 0.35 s, jumping straight to the result under prefers-reduced-motion.`,
    ),
  },
  pulse: {
    id: "pulse",
    layerClass: "PulseLayer",
    view: WORLD,
    fields: [
      ...latLngFields,
      { name: "value", type: "number", required: false, description: b("强度，按最大值归一：涟漪更大更快", "Strength, normalised to the maximum: bigger, faster rings") },
      { name: "t", type: "number", required: false, description: b("相位偏移（秒），例如事件时间，让涟漪错开", "Phase offset in seconds, e.g. event time, so rings do not beat together") },
      { name: "category", type: "string", required: false, description: b("分类着色", "Colour by category") },
      { name: "name", type: "string", required: false, description: b("提示框标题和标签", "Tooltip title and label") },
    ],
    options: [
      { name: "radius", type: "number", default: "30", description: b("最大涟漪半径（像素）", "Largest ring radius, px") },
      { name: "period", type: "number", default: "2.4", description: b("一圈涟漪的秒数", "Seconds per ring") },
      { name: "rings", type: "number", default: "2", description: b("每个点同时有几圈", "Rings in flight per point") },
      { name: "maxActive", type: "number", default: "40", description: b("最多同时脉冲的点（取最强的），其余画静态点", "At most this many points pulse (the strongest); the rest are static") },
      { name: "scheme / color", type: "string", default: '"neon"', description: b("分类色板或单色", "Categorical scheme or single colour") },
      { name: "labels", type: "boolean", default: "false", description: b("显示名字", "Show names") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "radius", label: b("涟漪半径", "Ring radius"), kind: "range", min: 16, max: 60, step: 2, default: 30 },
      { key: "period", label: b("周期（秒）", "Period (s)"), kind: "range", min: 1, max: 5, step: 0.2, default: 2.4 },
      { key: "colorBy", label: b("颜色", "Colour"), kind: "select", options: [{ value: "category", label: b("按类别", "By category") }, { value: "single", label: b("单色", "Single") }], default: "category" },
      { key: "labels", label: b("标签", "Labels"), kind: "toggle", default: true },
    ],
    dataNotes: b(
      "演示数据是示例：城市坐标真实，强度和类别是虚构的。动画用共享的节流 rAF 循环，页面隐藏时暂停；系统设置“减少动态效果”时、导出 PNG 和缩略图里画成静态同心圈。",
      "Demo data is a sample: real city coordinates, invented strengths and kinds. Animation runs on the shared throttled rAF loop and pauses in hidden tabs; with reduced motion, in PNG export and thumbnails it becomes static concentric circles.",
    ),
  },
  heatmap: {
    id: "heatmap",
    layerClass: "HeatmapLayer",
    view: WORLD,
    fields: [...latLngFields, { name: "weight", type: "number", required: false, description: b("点的权重，默认 1", "Point weight, default 1") }],
    options: [
      { name: "radius", type: "number", default: "26", description: b("核半径（屏幕像素，高斯核约 2σ）", "Kernel radius in screen px (Gaussian, ~2σ)") },
      { name: "scheme", type: '"aurora" | "ocean" | "violet" | "ember"', default: '"ember" (暗) / "violet" (纸)', description: b("感知均匀的单色带", "Perceptually uniform sequential scheme") },
      { name: "opacity", type: "number", default: "0.85", description: b("整体不透明度", "Overall opacity") },
      { name: "threshold", type: "number", default: "0.05", description: b("低于最高密度这个比例的地方透明，露出底图", "Below this share of the peak stays transparent") },
      { name: "cell", type: "number", default: "3", description: b("密度网格（像素）；越小越细越慢", "Density grid in px; smaller is smoother and slower") },
      { name: "maxDensity", type: "number", default: "frame max", description: b("固定顶端颜色对应的密度，便于多图比较", "Fix the density at the top colour to compare maps") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "radius", label: b("核半径", "Radius"), kind: "range", min: 10, max: 60, step: 2, default: 26 },
      { key: "scheme", label: b("色带", "Scheme"), kind: "select", options: SEQ_SCHEMES, default: "ember" },
      { key: "opacity", label: b("不透明度", "Opacity"), kind: "range", min: 0.4, max: 1, step: 0.05, default: 0.85 },
      pointsControl(2400, 8000),
    ],
    dataNotes: b(
      `${SAMPLE_NOTE.zh} 纯 Canvas 2D 实现（密度网格 + 分档填色），实时地图、静态出图和 Node 里是同一份代码；图例写“相对密度”，因为颜色只表示相对最高处的比例。`,
      `${SAMPLE_NOTE.en} Pure Canvas 2D (density grid + banded fills): the same code runs on the live map, still images and Node. The legend says “relative density” because colour shows the share of the peak only.`,
    ),
  },
  hexbin: binApi("hexbin"),
  grid: binApi("grid"),
  "chart-marker": {
    id: "chart-marker",
    layerClass: "ChartMarkerLayer",
    view: WORLD,
    fields: [
      ...latLngFields,
      { name: "parts", type: "Record<string, number>", required: true, description: b("构成：部分名 → 数值；总和决定大小", "Composition: part → value; the total sets the size") },
      { name: "name", type: "string", required: false, description: b("标签和提示框标题", "Label and tooltip title") },
    ],
    options: [
      { name: "kind", type: '"donut" | "pie"', default: '"donut"', description: b("环形或饼形", "Donut or pie") },
      { name: "maxRadius / minRadius", type: "number", default: "26 / 5", description: b("最大、最小半径（像素），面积按 √ 缩放", "Largest and smallest radius in px (sqrt scale)") },
      { name: "maxParts", type: "number", default: "4", description: b("最多几个扇区，其余合并成“其他”", "At most this many sectors; the rest merge into “Other”") },
      { name: "parts", type: "{ order?, labels? }", default: "by total", description: b("扇区顺序和显示名", "Sector order and display names") },
      { name: "scheme", type: '"neon" | "soft"', default: '"neon"', description: b("分类色板", "Categorical scheme") },
      { name: "labels", type: "boolean", default: "true", description: b("给最大的几个写名字", "Label the largest markers") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "kind", label: b("样式", "Kind"), kind: "select", options: [{ value: "donut", label: b("环形", "Donut") }, { value: "pie", label: b("饼形", "Pie") }], default: "donut" },
      { key: "maxRadius", label: b("最大半径", "Max radius"), kind: "range", min: 14, max: 40, step: 2, default: 26 },
      { key: "maxParts", label: b("最多扇区", "Max sectors"), kind: "range", min: 2, max: 4, step: 1, default: 4 },
      { key: "scheme", label: b("色板", "Scheme"), kind: "select", options: CAT_SCHEMES, default: "neon" },
      { key: "labels", label: b("标签", "Labels"), kind: "toggle", default: true },
    ],
    dataNotes: b(
      "演示数据是示例：机构坐标真实，产出构成（期刊、会议、预印本、专著、数据集）是虚构的。扇区最多 4 个，超出的合并为“其他”；大小图例和比例符号一致。",
      "Demo data is a sample: real institution coordinates, invented output mix (journal, conference, preprint, book, dataset). At most 4 sectors, the rest merge into “Other”; the size legend matches proportional symbols.",
    ),
  },
};

const binExample = (id: "hexbin" | "grid"): ExampleFn => (s, api) => `${HEADER(["HexbinLayer"])}
${SAMPLE_POINTS_SRC}

${hostBlock(s, api.view)}

map.addLayer(
  new HexbinLayer({
    data: samplePoints(${s.points}), // rows of { lat, lng, weight?, name? }
    shape: ${q(id === "grid" ? "square" : "hex")}, // "hex" 六边形 | "square" 方格
    size: ${s.size}, // cell size in screen px
    aggregate: ${q(s.aggregate)}, // "count" | "sum" (of weight)
    scheme: ${q(s.scheme)}, // "aurora" | "ocean" | "violet" | "ember"
    classes: ${s.classes}, // 3–7 stepped classes
    method: ${q(s.method)}, // "quantile" | "equal" | "jenks"
    title: ${q(s.aggregate === "sum" ? "每格权重" : "每格点数")},
  }),
);
${FOOTER}`;

export const EXAMPLES_B1: Record<string, ExampleFn> = {
  cluster: (s, api) => `${HEADER(["ClusterLayer", "type ClusterBin"])}
${SAMPLE_POINTS_SRC}

${hostBlock(s, api.view, `
  // Click a cluster to zoom into its members.
  onClick: (hit) => {
    const bin = hit.datum as ClusterBin;
    if (bin.members.length > 1) map.getLeafletMap().fitBounds(bin.bounds, { padding: [40, 40], maxZoom: 9 });
  },`)}

map.addLayer(
  new ClusterLayer({
    data: samplePoints(${s.points}), // rows of { lat, lng, name?, weight? }
    cellSize: ${s.cellSize}, // px: points closer than this merge
    minPoints: 2, // smaller groups are drawn as single points
    maxRadius: 26, // px of the largest cluster
    sumWeight: ${s.sumWeight}, // true: numbers show the sum of weight
    title: "合作机构",
  }),
);
${FOOTER}`,
  pulse: (s, api) => `${HEADER(["PulseLayer"])}
// Sample data: real city coordinates, invented strengths (0–1) and kinds.
const events = [
${rows(LIVE_EVENTS, ([name, lat, lng, value, kind]) => `{ name: ${q(name)}, lat: ${lat}, lng: ${lng}, value: ${value}${s.colorBy === "category" ? `, category: ${q(kind)}` : ""} }`, LIVE_EVENTS.length)}
];

${hostBlock(s, api.view)}

map.addLayer(
  new PulseLayer({
    data: events,
    radius: ${s.radius}, // px of the largest ring
    period: ${s.period}, // seconds per ring
    rings: 2, // rings in flight per point
    maxActive: 40, // the strongest N pulse, the rest are static dots
    scheme: "neon", // categorical: "neon" | "soft"
    labels: ${s.labels},
    title: "新动态",
  }),
);
// Reduced motion, PNG export and still images show static concentric circles.
${FOOTER}`,
  heatmap: (s, api) => `${HEADER(["HeatmapLayer"])}
${SAMPLE_POINTS_SRC}

${hostBlock(s, api.view)}

map.addLayer(
  new HeatmapLayer({
    data: samplePoints(${s.points}), // rows of { lat, lng, weight? }
    radius: ${s.radius}, // kernel radius in screen px
    scheme: ${q(s.scheme)}, // "aurora" | "ocean" | "violet" | "ember"
    opacity: ${s.opacity},
    threshold: 0.05, // below 5% of the peak stays transparent
    title: "引用来源（相对密度）",
  }),
);
${FOOTER}`,
  hexbin: binExample("hexbin"),
  grid: binExample("grid"),
  "chart-marker": (s, api) => `${HEADER(["ChartMarkerLayer"])}
// Sample data: real institution coordinates, invented output mix.
const data = [
${rows(OUTPUT_MIX, ([name, lat, lng, ...v]) => `{ name: ${q(name)}, lat: ${lat}, lng: ${lng}, parts: { ${OUTPUT_PARTS.map((p, i) => `${p.key}: ${v[i]}`).join(", ")} } }`, OUTPUT_MIX.length)}
];

${hostBlock(s, api.view)}

map.addLayer(
  new ChartMarkerLayer({
    data,
    kind: ${q(s.kind)}, // "donut" | "pie"
    maxRadius: ${s.maxRadius}, // px of the largest total (sqrt scale)
    maxParts: ${s.maxParts}, // more parts merge into "其他 / Other"
    parts: {
      order: ${q(OUTPUT_PARTS.map((p) => p.key))},
      labels: ${q(Object.fromEntries(OUTPUT_PARTS.map((p) => [p.key, p.zh])))},
    },
    scheme: ${q(s.scheme)}, // "neon" | "soft"
    labels: ${s.labels},
    title: "论文数",
    unit: "篇",
  }),
);
${FOOTER}`,
};
