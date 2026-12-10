/** Milestones and decisions for roadmap.html (from the plan, section 7 and the user decisions D1–D5). */
export interface Milestone {
  id: "M1" | "M2" | "M3" | "M4";
  title: { zh: string; en: string };
  goal: { zh: string; en: string };
  exit: { zh: string; en: string };
}

export const MILESTONES: Milestone[] = [
  {
    id: "M1",
    title: { zh: "地基与学术站点必备", en: "Foundation and the academic essentials" },
    goal: { zh: "图层模型、设计令牌、图例、提示框、PNG 导出、leaflet 与 still 两个引擎、素纸主题、中英双语站点、机器可读目录；做完 P0。", en: "Layer model, design tokens, legend, tooltip, PNG export, the leaflet and still engines, the paper theme, the bilingual site and the machine-readable catalogue; all P0 charts." },
    exit: { zh: "7 种 P0 各有测试、详情页、目录条目和完整示例；图库用 still 缩略图。", en: "Each of the 7 P0 charts has tests, a page, a catalogue entry and a complete example; the gallery uses still thumbnails." },
  },
  {
    id: "M2",
    title: { zh: "密度、时间与联动", en: "Density, time and linking" },
    goal: { zh: "回答“随时间怎么变、哪里最密”；聚合、热力、六边形、时间轴、小多图、动画变化、联动视图等。", en: "Answer “how does it change” and “where is it densest”: cluster, heatmap, hexbin, timeline, small multiples, animated change, linked views." },
    exit: { zh: "每种图型有演示、参数、代码和数据格式；动画在减少动态效果下全部有替代。", en: "Every chart has a demo, controls, code and data docs; every animation has a reduced-motion fallback." },
  },
  {
    id: "M3",
    title: { zh: "流向、比较与投影", en: "Flows, comparison and projections" },
    goal: { zh: "更丰富的流、区域比较、换投影：OD 流向、迁移、粒子、路径、双变量、圆形变形图、方块地图、投影、地球、滚动叙事。", en: "Richer flows, regional comparison and projections: OD flows, migration, particles, paths, bivariate, Dorling, tile grid, projections, globe, scrollytelling." },
    exit: { zh: "新增 projected 引擎，与 Leaflet 并存；滚动叙事样例页。", en: "A projected engine beside Leaflet; a scrollytelling example." },
  },
  {
    id: "M4",
    title: { zh: "空间与三维（按需）", en: "Spatial and 3D (on demand)" },
    goal: { zh: "非学术场景或展示性图型：等值线、点密度、桑基地图、边捆绑、拉伸、山体阴影、泰森多边形、等时圈、矢量场、小地图。", en: "Non-academic or showcase charts: contour, dot density, Sankey, edge bundling, extrusion, hillshade, Voronoi, isochrones, vector fields, minimap." },
    exit: { zh: "按需求逐个做；webgl 引擎及降级路径。", en: "Built one by one on request; a webgl engine with fallbacks." },
  },
];

export const DECISIONS: { id: string; zh: string; en: string }[] = [
  { id: "D1", zh: "站点中文为主、保留英文术语，中英双语。", en: "The site is Chinese first, keeps English terms, and is bilingual." },
  { id: "D2", zh: "多个渲染引擎并存，不替换 Leaflet，按图型选引擎。", en: "Several rendering engines coexist; Leaflet is not replaced; the engine is chosen per chart type." },
  { id: "D3", zh: "图库是给 AI 看的样例集，API 给手写代码；示例是完整可运行片段，并发布 catalog.json 与 llms.txt。", en: "The gallery is a sample set for AI, the API is for hand-written code; examples are complete snippets, published with catalog.json and llms.txt." },
  { id: "D4", zh: "省、市级底图是每张图的开关，中国类图默认开启；数据包未发布前退回国家级。", en: "Province and city basemaps are a per-chart switch, on by default for China maps; until packs ship, maps fall back to countries." },
  { id: "D5", zh: "SVG、PDF 论文插图导出推迟；只做 PNG。素纸主题保留。", en: "SVG and PDF export are deferred; PNG only. The paper theme stays." },
];

export const BACKLOG: { zh: string; en: string }[] = [
  { zh: "SVG、PDF 矢量导出（D5 推迟）", en: "SVG and PDF vector export (deferred, D5)" },
  { zh: "中国省级、市级数据包（registerAdminPack 接口已就绪）", en: "China province and city data packs (the registerAdminPack interface is ready)" },
  { zh: "maplibre 街道级适配器", en: "A maplibre adapter for street-level maps" },
  { zh: "图层按需加载，核心体积降到 gzip 40 kB 以内", en: "Code-split layers to bring the core under 40 kB gzip" },
];
