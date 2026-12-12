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
    title: { zh: "地基与学术必备", en: "Foundations and the academic essentials" },
    goal: { zh: "图层模型、设计令牌、图例、提示框、PNG 导出，Leaflet 与 still 两个引擎，素纸主题，中英双语站点和机器可读目录。P0 图型全部完成。", en: "The layer model, design tokens, legend, tooltip and PNG export; the Leaflet and still engines; the paper theme; a bilingual site and a machine-readable catalogue. Every P0 chart." },
    exit: { zh: "7 种 P0 图型各有测试、详情页、目录条目和完整示例；图库用 still 缩略图。", en: "Each of the 7 P0 charts has tests, a page, a catalogue entry and a complete example; the gallery runs on still thumbnails." },
  },
  {
    id: "M2",
    title: { zh: "密度、时间与联动", en: "Density, time and linking" },
    goal: { zh: "回答“随时间怎么变”和“哪里最密”：聚合、热力、六边形、时间轴、小多图、动画变化、联动视图等。", en: "Answer “how does it change?” and “where is it densest?”: clusters, heatmaps, hexbins, a timeline, small multiples, animated change and linked views." },
    exit: { zh: "每种图型都有演示、参数、代码和数据格式；每一种动画在“减少动态效果”下都有替代。", en: "Every chart has a demo, controls, code and data docs, and every animation has a reduced-motion fallback." },
  },
  {
    id: "M3",
    title: { zh: "流向、比较与投影", en: "Flows, comparison and projections" },
    goal: { zh: "更丰富的流向、区域对比和投影：OD 流向、迁移、粒子、路径、双变量、圆形变形图、方块地图、投影、地球、滚动叙事。", en: "Richer flows, regional comparison and projections: OD flows, migration, particles, paths, bivariate maps, Dorling cartograms, tile grids, projections, the globe and scrollytelling." },
    exit: { zh: "新增 projected 引擎，与 Leaflet 并存；附一个滚动叙事示例页。", en: "A projected engine alongside Leaflet, plus a scrollytelling example page." },
  },
  {
    id: "M4",
    title: { zh: "空间与三维", en: "Space and 3D" },
    goal: { zh: "偏展示和非学术场景的图型：等值线、点密度、桑基地图、边捆绑、拉伸、山体阴影、泰森多边形、等时圈、矢量场、小地图。", en: "Showpiece and non-academic charts: contours, dot density, Sankey-on-map, edge bundling, extrusion, hillshade, Voronoi, isochrones, vector fields and the minimap." },
    exit: { zh: "逐个交付，按需要选用渲染引擎并保留降级路径。", en: "Delivered one at a time, each on the engine that suits it, with a fallback path." },
  },
];

export const DECISIONS: { id: string; zh: string; en: string }[] = [
  { id: "D1", zh: "站点以中文为主，保留英文术语，同时提供完整的英文版。", en: "Chinese first, English terms kept, and a complete English edition alongside." },
  { id: "D2", zh: "多个渲染引擎并存，不替换 Leaflet，每种图型选最合适的引擎。", en: "Several rendering engines coexist. Leaflet stays, and each chart type picks the engine that suits it." },
  { id: "D3", zh: "图库是给 AI 参考的样例集，API 留给手写代码；示例完整、可独立运行，并发布 catalog.json 与 llms.txt。", en: "The gallery is reference material for AI and the API is for hand-written code. Examples are complete and standalone, published with catalog.json and llms.txt." },
  { id: "D4", zh: "省、市级底图是每张图上的开关，中国地图默认开启；数据包发布前先退回国家级。", en: "Province and city basemaps are a per-chart switch, on by default for maps of China; until the data packs ship, maps fall back to country level." },
  { id: "D5", zh: "SVG 和 PDF 导出暂缓，目前只做 PNG；素纸主题保留。", en: "SVG and PDF export are deferred and PNG is all for now. The paper theme stays." },
];

export const BACKLOG: { zh: string; en: string }[] = [
  { zh: "SVG、PDF 矢量导出（D5 暂缓）", en: "SVG and PDF vector export (deferred, D5)" },
  { zh: "中国省级、市级数据包（registerAdminPack 接口已就绪）", en: "China province and city data packs (the registerAdminPack interface is ready)" },
  { zh: "面向街道级地图的 MapLibre 适配器", en: "A MapLibre adapter for street-level maps" },
  { zh: "更多按需加载的子路径入口（superlight-map/core 已提供）", en: "More on-demand subpath entries (superlight-map/core is already there)" },
];
