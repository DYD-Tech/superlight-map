/** M3 batch 7: sankey-on-map, edge bundling. Pure data (no library imports). */
import { HUBS } from "../../data/m2Data";
import { STUDY_PATHS } from "../../data/m3Data";
import { b, langControl, themeControl, q, rows, HEADER, hostBlock, FOOTER, CAT_SCHEMES, SEQ_SCHEMES, type ChartApi } from "../apiKit";
import type { ExampleFn } from "../m2/batch1";

export const SANKEY_VIEW = { center: [28, 40] as [number, number], zoom: 2 };
export const BUNDLE_VIEW = { center: [30, 10] as [number, number], zoom: 2 };

export const API_B7: Record<string, ChartApi> = {
  sankey: {
    id: "sankey",
    layerClass: "SankeyLayer",
    view: SANKEY_VIEW,
    fields: [
      { name: "path", type: "Place[]", required: true, description: b("途经地点（≥ 2）：国家码 / 中英文名，或 { lat, lng, name }", "Places in order (≥ 2): country code / name, or { lat, lng, name }") },
      { name: "value", type: "number", required: true, description: b("流量：决定带宽", "Flow: sets the ribbon width") },
      { name: "category", type: "string", required: false, description: b("着色类别，默认取第一个地点", "Colour category, default the first place") },
      { name: "name", type: "string", required: false, description: b("提示框标题", "Tooltip title") },
    ],
    options: [
      { name: "maxWidth", type: "number", default: "26", description: b("最忙路段的带宽（像素），其余按比例", "Width of the busiest segment, px; others in proportion") },
      { name: "gap", type: "number", default: "1", description: b("并行带之间的间隙（像素）", "Gap between parallel ribbons, px") },
      { name: "bend", type: "number", default: "22", description: b("在节点前多远开始转弯（像素）", "How far before a node ribbons start to curve, px") },
      { name: "scheme / categories", type: '"neon" | "soft" / string[]', default: '"neon" / first seen', description: b("类别配色和顺序（也决定并行带的排列顺序）", "Category colours and order (also the lane order)") },
      { name: "labels", type: "boolean", default: "true", description: b("节点名称", "Node labels") },
      { name: "opacity / title / unit", type: "number / string / string", default: "0.8", description: b("带的不透明度；图例标题；单位", "Ribbon opacity; legend title; unit") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "maxWidth", label: b("最大带宽", "Max width"), kind: "range", min: 10, max: 40, step: 2, default: 26 },
      { key: "bend", label: b("转弯距离", "Bend"), kind: "range", min: 0, max: 48, step: 2, default: 22 },
      { key: "scheme", label: b("配色", "Scheme"), kind: "select", options: CAT_SCHEMES, default: "neon" },
      { key: "labels", label: b("节点名", "Labels"), kind: "toggle", default: true },
    ],
    dataNotes: b(
      "演示数据是虚构的：本科 → 硕士 → 博士所在国家的学生流动路径和人数都是编的，只用来展示图形。地点用国家中心点；同一段路上的带并排堆叠（顺序固定），在节点处用三次曲线平滑地分叉、汇合。节点圆的大小是经过它的最大流量（流入、流出取大）。路线多了会难读，适合少数几条主干。路段画成屏幕直线，不走大圆。节点名在节点四周 8 个候选位置里挑：不出画布、不压已放的标签，尽量少压带子；实在放不下就省略。",
      "Demo data is invented: study paths (bachelor → master → PhD country) and counts are made up, only to show the chart. Places are country centroids; ribbons sharing a segment stack side by side in a fixed order and split / merge smoothly at nodes with cubic curves. Node size is its largest throughput (in or out). Hard to read with many routes: use it for a few trunk flows. Segments are straight on screen, not great circles. Node labels pick one of 8 spots around the node: inside the canvas, clear of labels already placed, covering as little ribbon as possible; a label with no room is skipped.",
    ),
  },
  bundling: {
    id: "bundling",
    layerClass: "BundlingLayer",
    view: BUNDLE_VIEW,
    fields: [
      { name: "from / to", type: "Place", required: true, description: b("两端：国家码 / 中英文名，或 { lat, lng, name }", "Endpoints: country code / name, or { lat, lng, name }") },
      { name: "value", type: "number", required: false, description: b("权重：线的颜色和粗细，默认 1", "Weight: line colour and width, default 1") },
    ],
    options: [
      { name: "strength", type: "number", default: "0.9", description: b("捆绑程度 0–1：0 是直线；绘制时插值，不重算", "Bundling 0–1: 0 = straight; blended at draw time, no recompute") },
      { name: "compatibility", type: "number", default: "0.6", description: b("边的相容阈值：越低越多的边会被捆在一起", "Edge compatibility threshold: lower bundles more edges together") },
      { name: "cycles / iterations / stiffness", type: "number", default: "5 / 50 / 0.1", description: b("FDEB 参数：细分轮数、首轮迭代次数、弹簧系数", "FDEB parameters: subdivision cycles, first-cycle iterations, spring constant") },
      { name: "scheme", type: '"aurora" | "ocean" | "violet" | "ember"', default: '"aurora" (暗) / "ocean" (纸)', description: b("按权重的单色渐变", "Sequential colours by weight") },
      { name: "lineWidth / opacity", type: "number", default: "1.1 / 0.35", description: b("线宽；不透明度（暗色主题叠加发光）", "Line width; opacity (additive glow on dark themes)") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "strength", label: b("捆绑程度", "Strength"), kind: "range", min: 0, max: 1, step: 0.05, default: 0.9 },
      { key: "edges", label: b("边数（示例）", "Edges (sample)"), kind: "select", options: [{ value: "80", label: b("80 条", "80 edges") }, { value: "160", label: b("160 条", "160 edges") }, { value: "280", label: b("280 条", "280 edges") }], default: "160" },
      { key: "compatibility", label: b("相容阈值", "Compatibility"), kind: "range", min: 0.4, max: 0.85, step: 0.05, default: 0.6 },
      { key: "scheme", label: b("色带", "Scheme"), kind: "select", options: SEQ_SCHEMES, default: "aurora" },
    ],
    dataNotes: b(
      "演示数据是示例：研究城市坐标真实，合作边是用固定种子随机抽的，权重是虚构的。捆绑用力导向边捆绑（FDEB，Holten & van Wijk 2009）：边被逐轮细分，相容的边（方向、长度、位置、可见性四项）在对应点上互相吸引，弹簧保持平滑。在 Web 墨卡托平面里按数据和参数算一次并缓存，平移缩放只重新投影；“捆绑程度”在直线和捆绑结果之间插值。悬停一条边会高亮它的捆绑路径，并用虚线画出它真实的直线走向。捆绑会扭曲单条边的走向，只适合看整体模式。",
      "Demo data is a sample: real research-city coordinates, edges drawn with a fixed seed, invented weights. Bundling is force-directed edge bundling (FDEB, Holten & van Wijk 2009): edges are subdivided cycle by cycle, compatible edges (angle, scale, position, visibility) attract point by point and springs keep them smooth. Computed once per data and options in the Web Mercator plane and cached; pan and zoom only re-project, and Strength blends between straight and bundled. Hovering an edge highlights its bundled path and draws its true straight course dashed. Bundling distorts individual edges: read it for overall patterns only.",
    ),
  },
};

const BUNDLE_SRC = `// Sample data: real research-city coordinates; edges drawn with a fixed seed, invented weights.
const HUBS: [string, number, number, number][] = [
${HUBS.map((h) => `  ${JSON.stringify(h)},`).join("\n")}
];
function collaborationEdges(n: number, seed = 11) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const total = HUBS.reduce((t, h) => t + h[3], 0);
  const pick = () => {
    let r = rnd() * total;
    for (const h of HUBS) if ((r -= h[3]) <= 0) return h;
    return HUBS[0];
  };
  const seen = new Set<string>();
  const out: { from: { lat: number; lng: number; name: string }; to: { lat: number; lng: number; name: string }; value: number }[] = [];
  for (let guard = 0; out.length < n && guard < n * 50; guard++) {
    const a = pick();
    const b = pick();
    if (a === b || Math.hypot(a[1] - b[1], a[2] - b[2]) < 15) continue; // long-haul only
    const j = () => (rnd() - 0.5) * 1.2; // jitter: no exactly shared endpoints
    const key = \`\${a[0]}|\${b[0]}|\${out.length % 3}\`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ from: { lat: a[1] + j(), lng: a[2] + j(), name: a[0] }, to: { lat: b[1] + j(), lng: b[2] + j(), name: b[0] }, value: Math.round(1 + rnd() * rnd() * 40) });
  }
  return out;
}`;

export const EXAMPLES_B7: Record<string, ExampleFn> = {
  sankey: (s, api) => `${HEADER(["SankeyLayer"])}
// Sample data (INVENTED): study paths bachelor → master → PhD, by country, with student counts.
const paths: [string[], number][] = [
${rows(STUDY_PATHS, (r) => q(r), STUDY_PATHS.length)}
];

${hostBlock(s, api.view)}

map.addLayer(
  new SankeyLayer({
    data: paths.map(([path, value]) => ({ path, value })), // category defaults to the first place
    maxWidth: ${s.maxWidth}, // px for the busiest segment
    bend: ${s.bend}, // px before a node where ribbons start to curve
    scheme: ${q(s.scheme)}, // "neon" | "soft"
    labels: ${s.labels},
    title: "本科所在国",
    unit: "人",
  }),
);
${FOOTER}`,
  bundling: (s, api) => `${HEADER(["BundlingLayer"])}
${BUNDLE_SRC}

${hostBlock(s, api.view)}

map.addLayer(
  new BundlingLayer({
    data: collaborationEdges(${s.edges}), // [{ from, to, value? }]
    strength: ${s.strength}, // 0 = straight lines, 1 = fully bundled
    compatibility: ${s.compatibility}, // lower = more edges bundled together
    scheme: ${q(s.scheme)},
    title: "合作强度（示例）",
  }),
);
${FOOTER}`,
};
