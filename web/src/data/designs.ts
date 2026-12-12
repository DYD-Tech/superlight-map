/**
 * Gallery designs: basemap theme × line style × palette combinations chosen to
 * look clearly different. Together they cover every line style, both
 * basemaps and every palette.
 */
export interface Design {
  id: string;
  /** Card title (Chinese). */
  name: string;
  /** One line under the title. */
  description: string;
  theme: "hologram" | "nightfall";
  line: "pulse" | "cartographic" | "needle" | "bundle" | "circuit" | "survey" | "tube";
  palette: "mint-sky" | "azure-cyan" | "ice-teal" | "electric-ice" | "aqua-lime" | "coral-cyan";
}

export const DESIGNS: Design[] = [
  {
    id: "pulse-hologram",
    name: "流光 · 全息",
    description: "发光弧线上有光点从枢纽流向各机构，是库里唯一的动画样式。",
    theme: "hologram",
    line: "pulse",
    palette: "mint-sky",
  },
  {
    id: "cartographic-nightfall",
    name: "制图流向 · 夜幕",
    description: "按制图学流向图原则：线宽表示论文数，引用带箭头，交叉处有描边分隔。",
    theme: "nightfall",
    line: "cartographic",
    palette: "mint-sky",
  },
  {
    id: "needle-hologram",
    name: "渐变锥线 · 全息",
    description: "不用箭头：引用由粗到细、由亮到暗收成针尖，合作是两端收尖的梭形。",
    theme: "hologram",
    line: "needle",
    palette: "azure-cyan",
  },
  {
    id: "bundle-nightfall",
    name: "汇流束 · 夜幕",
    description: "相近机构汇成干线，合作与引用并排走两条车道，最粗的干线标出篇数。",
    theme: "nightfall",
    line: "bundle",
    palette: "aqua-lime",
  },
  {
    id: "circuit-hologram",
    name: "电路走线 · 全息",
    description: "只走 0°、45°、90°，同方向的线并成总线，像电路板或地铁图。",
    theme: "hologram",
    line: "circuit",
    palette: "aqua-lime",
  },
  {
    id: "survey-nightfall",
    name: "测绘线 · 夜幕",
    description: "真实大圆航线画成细线，最强的连线标出篇数和测地距离。",
    theme: "nightfall",
    line: "survey",
    palette: "ice-teal",
  },
  {
    id: "tube-hologram",
    name: "立体管线 · 全息",
    description: "带投影、暗边和高光的立体管道，强连接压在弱连接上面。",
    theme: "hologram",
    line: "tube",
    palette: "coral-cyan",
  },
  {
    id: "pulse-nightfall",
    name: "流光 · 夜幕",
    description: "同一种动画样式放在中性炭黑底图上，冷暖配色对比更强。",
    theme: "nightfall",
    line: "pulse",
    palette: "coral-cyan",
  },
  {
    id: "cartographic-hologram",
    name: "制图流向 · 全息",
    description: "制图样式配电蓝与冰白，箭头指向被引用的机构。",
    theme: "hologram",
    line: "cartographic",
    palette: "electric-ice",
  },
  {
    id: "needle-nightfall",
    name: "渐变锥线 · 夜幕",
    description: "锥线配冰白与青蓝，单色系只靠明暗区分合作和引用。",
    theme: "nightfall",
    line: "needle",
    palette: "ice-teal",
  },
  {
    id: "tube-nightfall",
    name: "立体管线 · 夜幕",
    description: "管线放在炭黑底图上，深海蓝与青色的明暗层次更清楚。",
    theme: "nightfall",
    line: "tube",
    palette: "azure-cyan",
  },
  {
    id: "survey-hologram",
    name: "测绘线 · 全息",
    description: "细线和标注叠在全息底图的经纬网上，像一张测绘底稿。",
    theme: "hologram",
    line: "survey",
    palette: "electric-ice",
  },
];

/** Showcase URL for a design, relative to the site base. */
export function designHref(design: Pick<Design, "theme" | "line" | "palette">, base = "./"): string {
  const query = new URLSearchParams({ theme: design.theme, line: design.line, palette: design.palette });
  return `${base}map.html?${query.toString()}`;
}

/** English card text for each design: [name, one line]. */
export const DESIGN_EN: Record<string, [string, string]> = {
  "pulse-hologram": ["Pulse · Hologram", "Glowing arcs with light travelling from the hub to each institution. The only animated line style in the library."],
  "cartographic-nightfall": ["Cartographic · Nightfall", "Classic flow-map rules: width shows papers, citations carry arrowheads, crossings are cased apart."],
  "needle-hologram": ["Needle · Hologram", "No arrowheads: citations taper from thick and bright to a fine point; collaborations are spindles pointed at both ends."],
  "bundle-nightfall": ["Bundle · Nightfall", "Nearby institutions merge into trunk lines, collaboration and citation run in separate lanes, and the thickest trunks carry paper counts."],
  "circuit-hologram": ["Circuit · Hologram", "Lines turn only at 0°, 45° and 90°, and parallel routes join into a bus, like a circuit board or a metro map."],
  "survey-nightfall": ["Survey · Nightfall", "True great-circle routes as fine lines; the strongest links are labelled with papers and geodesic distance."],
  "tube-hologram": ["Tube · Hologram", "Solid pipes with a shadow, a dark edge and a highlight; strong links sit on top of weak ones."],
  "pulse-nightfall": ["Pulse · Nightfall", "The same animated style on a neutral charcoal basemap, where warm and cool colours contrast harder."],
  "cartographic-hologram": ["Cartographic · Hologram", "The cartographic style in electric blue and ice white, with arrowheads pointing at the cited institution."],
  "needle-nightfall": ["Needle · Nightfall", "Needles in ice white and teal: one hue family, so only light and dark separate collaboration from citation."],
  "tube-nightfall": ["Tube · Nightfall", "Pipes on a charcoal basemap, where deep-sea blue and teal read in clearer layers."],
  "survey-hologram": ["Survey · Hologram", "Fine lines and labels over the hologram graticule, like a surveyor's working sheet."],
};

/** A design's name and one-liner in the page language. */
export function designText(design: Design, lang: "zh" | "en"): { name: string; description: string } {
  const en = DESIGN_EN[design.id];
  return lang === "en" && en ? { name: en[0], description: en[1] } : { name: design.name, description: design.description };
}
