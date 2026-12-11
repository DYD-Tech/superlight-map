/** M3 batch 8: inset map, minimap. Pure data (no library imports). */
import { COUNTRY_PAPERS } from "../../data/demoData";
import { EU_SITES } from "../../data/m3Data";
import { b, langControl, themeControl, q, rows, HEADER, hostBlock, FOOTER, type ChartApi } from "../apiKit";
import type { ExampleFn } from "../m2/batch1";
import { INSET_REGIONS, insetRegion } from "./shared";

export const MINIMAP_VIEW = { center: [49, 9] as [number, number], zoom: 5 };

const POSITIONS = [
  { value: "top-right", label: b("右上", "Top right") },
  { value: "bottom-right", label: b("右下", "Bottom right") },
  { value: "top-left", label: b("左上", "Top left") },
];

export const API_B8: Record<string, ChartApi> = {
  inset: {
    id: "inset",
    layerClass: "InsetLayer",
    view: { center: [20, 10], zoom: 2 },
    fields: [{ name: "layers", type: "Layer[]", required: true, description: b("插图里画的图层（独立实例；和主图同样的选项就共用色标）", "Layers drawn inside (their own instances; same options as the main layers share the colour scale)") }],
    options: [
      { name: "center / zoom", type: "[lat, lng] / number", default: "—", description: b("插图的中心和缩放（Web 墨卡托）", "Centre and zoom of the inset (Web Mercator)") },
      { name: "position", type: '"top-right" | "top-left" | "bottom-right" | "bottom-left" | {x,y}', default: '"top-right"', description: b("放在哪个角，或左上角像素坐标", "Corner, or the top-left in container px") },
      { name: "width / height", type: "number", default: "260 / 180", description: b("插图大小（像素，最多占地图一半）", "Size, px (at most half the map)") },
      { name: "shape", type: '"rect" | "circle"', default: '"rect"', description: b("矩形或圆形框", "Rectangle or circle frame") },
      { name: "leader", type: "boolean", default: "true", description: b("在主图上框出范围并画引线", "Outline the covered area on the main map and draw a leader line") },
      { name: "basemap / title / margin", type: "boolean / string / number", default: "true / — / 12", description: b("插图底图；角标题；离边距离", "Basemap inside; caption; margin") },
      { name: "sync / zoomOffset", type: "boolean / number", default: "false / 2", description: b("跟随主图：插图以主图中心为中心、比主图放大 zoomOffset 级，平移缩放时同步，主图上的范围框也跟着走（放大镜）", "Follow the main map: centred on the main map's centre, zoomOffset levels closer, in step with panning and zooming; the box on the main map follows (a magnifier)") },
      { name: "attach(map) / applyClick(hit, leafletMap)", type: "method", default: "—", description: b("接上点击：点插图时，固定插图让主图聚焦到点击处（缩放到插图的级别），跟随模式只平移过去", "Wire clicks: a click on a fixed inset focuses the main map there (at the inset's zoom); in follow mode it pans there") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "region", label: b("插图范围", "Inset area"), kind: "select", options: Object.entries(INSET_REGIONS).map(([value, r]) => ({ value, label: b(r.zh, r.en) })), default: "europe" },
      { key: "shape", label: b("框形", "Frame"), kind: "select", options: [{ value: "rect", label: b("矩形", "Rectangle") }, { value: "circle", label: b("圆形", "Circle") }], default: "rect" },
      { key: "position", label: b("位置", "Position"), kind: "select", options: POSITIONS, default: "top-right" },
      { key: "leader", label: b("引线", "Leader line"), kind: "toggle", default: true },
      { key: "sync", label: b("跟随主图（放大镜）", "Follow the main map (magnifier)"), kind: "toggle", default: false },
    ],
    dataNotes: b(
      "演示数据是示例：国家真实，论文数是虚构的。插图是第二个 Web 墨卡托视图，画在主图的一角：框内先画底图，再在平移、裁剪过的画布上画自己的图层；主图上用虚线框出插图覆盖的范围并画引线。默认插图是固定视图；打开“跟随主图”后变成放大镜：以主图中心为中心、放大两级，随主图平移缩放，主图上的范围框也跟着移动。点插图会让主图聚焦到点击处（跟随模式下只平移）。主图和插图各用一个图层实例，选项相同所以色标相同、图例只有一份。110m 底图上没有轮廓的小国家（新加坡、香港）在等值区域图里画成圆点，放大的插图更容易看清。",
      "Demo data is a sample: real countries, invented papers. The inset is a second Web Mercator view in a corner of the main map: its basemap is painted first, then its own layers on a translated, clipped canvas; the covered area is outlined on the main map with a leader line. By default the inset is a fixed view; “Follow the main map” turns it into a magnifier centred on the main map's centre two zoom levels closer, in step with panning and zooming, with the box on the main map following. A click on the inset focuses the main map there (in follow mode it only pans). Main map and inset each use a layer instance with the same options, so they share the colour scale and there is one legend. Small countries without a 110m outline (Singapore, Hong Kong) are drawn as dots by the choropleth, easier to see in an enlarged inset.",
    ),
  },
  minimap: {
    id: "minimap",
    layerClass: "MinimapLayer",
    view: MINIMAP_VIEW,
    fields: [{ name: "—", type: "—", required: false, description: b("不需要数据：读主图当前视野", "No data: reads the main map's current view") }],
    options: [
      { name: "position", type: '"bottom-right" | "bottom-left" | "top-right" | "top-left"', default: '"bottom-right"', description: b("放在哪个角", "Corner") },
      { name: "width", type: "number", default: "200", description: b("展开时的宽度（像素）；高度按世界比例", "Open width, px; height follows the world") },
      { name: "collapsed", type: "boolean", default: "true", description: b("默认折叠成一个按钮", "Start collapsed to a button") },
      { name: "attach(map)", type: "method", default: "—", description: b("接上 SuperlightMap 的点击：按钮展开 / 收起，点小地图跳过去", "Wire SuperlightMap clicks: the button opens / closes, a click on the minimap pans there") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "open", label: b("展开（库默认折叠）", "Open (library default: collapsed)"), kind: "toggle", default: true },
      { key: "position", label: b("位置", "Position"), kind: "select", options: [{ value: "bottom-right", label: b("右下", "Bottom right") }, { value: "top-right", label: b("右上", "Top right") }, { value: "bottom-left", label: b("左下", "Bottom left") }], default: "bottom-right" },
      { key: "width", label: b("宽度", "Width"), kind: "range", min: 140, max: 300, step: 10, default: 200 },
    ],
    dataNotes: b(
      "主图的数据是示例：35 个欧洲研究城市的坐标真实，论文数是虚构的。小地图是简化的世界陆地（110m，纬度约 ±75°），视野框由主图的墨卡托投影反算得到，随拖动和缩放实时更新。点小地图把主图平移到那里；右上角 × 或折叠按钮切换展开。只适用于 Web 墨卡托引擎（Leaflet、静态图）。",
      "Main-map data is a sample: real coordinates of 35 European research cities, invented papers. The minimap is simplified world land (110m, about ±75° latitude); the view box is inverted from the main map's Mercator projection and follows panning and zooming live. Click the minimap to pan there; the × or the collapsed button toggles it. Web Mercator engines only (Leaflet, still).",
    ),
  },
};

export const EXAMPLES_B8: Record<string, ExampleFn> = {
  inset: (s, api) => {
    const r = insetRegion(s.region);
    return `${HEADER(["ChoroplethLayer", "InsetLayer"])}
// Sample data: real countries, invented paper counts.
const countries = [
${rows(COUNTRY_PAPERS, ([code, value]) => `{ code: ${q(code)}, value: ${value} }`, COUNTRY_PAPERS.length)}
];
// Same options for the main layer and the inset's copy: one colour scale, one legend.
const choropleth = () => new ChoroplethLayer({ data: countries, scheme: "aurora", classes: 5, title: "合作论文数", unit: "篇" });

${hostBlock(s, api.view)}

map.addLayer(choropleth());
const inset = new InsetLayer({
  layers: [choropleth()],
  center: ${q(r.center)},
  zoom: ${r.zoom},
  position: ${q(s.position)},
  shape: ${q(s.shape)}, // "rect" | "circle"
  leader: ${s.leader}, // outline the area on the main map + leader line
  title: ${q(r.zh)},
  sync: ${s.sync === true}, // true: follow the main map as a magnifier (zoomOffset levels closer)
  zoomOffset: 2,
});
map.addLayer(inset); // added last: drawn and hit-tested on top
inset.attach(map); // click the inset: focus the main map there (with sync: pan there)
${FOOTER}`;
  },
  minimap: (s, api) => `${HEADER(["ProportionalLayer", "MinimapLayer"])}
// Sample data: real city coordinates, invented paper counts.
const sites = [
${rows(EU_SITES, ([name, lat, lng, papers]) => `{ name: ${q(name)}, lat: ${lat}, lng: ${lng}, value: ${papers} }`, EU_SITES.length)}
];

${hostBlock(s, api.view)}

map.addLayer(new ProportionalLayer({ data: sites, title: "论文数", unit: "篇" }));
const minimap = new MinimapLayer({
  position: ${q(s.position)},
  width: ${s.width}, // px; height follows the world
  collapsed: ${!s.open}, // library default: collapsed to a button
});
map.addLayer(minimap);
minimap.attach(map); // button toggles; click on the minimap pans there
${FOOTER}`,
};
