/** M2 batch 3: od-flows, migration, particles, path, itinerary, track. Pure data (no library imports). */
import { INSTITUTIONS } from "../../data/demoData";
import { FLIGHT, PAPER_FLOWS, RESEARCHER_MOVES, ROUTES, TRIP } from "../../data/m2Data";
import { b, langControl, themeControl, WORLD, q, rows, HEADER, hostBlock, FOOTER, DIV_SCHEMES, type ChartApi, type ControlDef } from "../apiKit";
import type { ExampleFn } from "./batch1";

const YEARS = [...new Set(RESEARCHER_MOVES.map((r) => r[3]))];
const placeField = (name: string, zh: string, en: string) => ({ name, type: "string | number | { lat, lng, name? }", required: true, description: b(`${zh}：国家代码或名称（落在质心），或经纬度`, `${en}: country code or name (snaps to the centroid), or coordinates`) });
const odFields = [placeField("origin", "起点", "Origin"), placeField("dest", "终点", "Destination"), { name: "value", type: "number", required: true, description: b("流量；同一对起止点会累加", "Flow; summed per pair") }, { name: "year", type: "number", required: false, description: b("年份，配合 year 选项筛选", "Year, filtered with the year option") }];
const odOptions = [
  { name: "top", type: "number", default: "20", description: b("只画最大的 N 条，其余合计写在图例里", "Draw only the biggest N; the rest are totalled in the legend") },
  { name: "mode", type: '"both" | "net"', default: '"both"', description: b("双向并排，或只画净流量", "Both directions side by side, or net only") },
  { name: "maxWidth / minWidth", type: "number", default: "9 / 1", description: b("线宽（像素），按 √ 缩放", "Line width in px, sqrt scale") },
  { name: "curvature", type: "number", default: "0.18", description: b("弧度", "Arc curvature") },
  { name: "year", type: "number | null", default: "null", description: b("只看这一年", "Only this year") },
  { name: "labels / title / unit", type: "boolean / string", default: "true", description: b("端点标签、图例标题和单位", "Endpoint labels, legend title, unit") },
];
const topControl: ControlDef = { key: "top", label: b("显示前几条", "Top N"), kind: "range", min: 3, max: 20, step: 1, default: 12 };
const modeControl: ControlDef = { key: "mode", label: b("方向", "Direction"), kind: "select", options: [{ value: "both", label: b("双向并排", "Both ways") }, { value: "net", label: b("净流量", "Net") }], default: "both" };
const yearControl = (def: string): ControlDef => ({ key: "year", label: b("年份", "Year"), kind: "select", options: [{ value: "all", label: b("全部年份", "All years") }, ...YEARS.map((y) => ({ value: String(y), label: b(String(y), String(y)) }))], default: def });
const MOVES_NOTE = b("演示数据是示例：国家真实，研究人员流动人数是虚构的。", "Demo data is a sample: real countries, invented counts of researchers moving.");
const inst = (name: string) => INSTITUTIONS.find((i) => i[0] === name)!;

export const API_B3: Record<string, ChartApi> = {
  "od-flows": {
    id: "od-flows",
    layerClass: "OdFlowsLayer",
    view: WORLD,
    fields: odFields,
    options: odOptions,
    controls: [themeControl, langControl, topControl, modeControl, { key: "maxWidth", label: b("最粗线宽", "Max width"), kind: "range", min: 4, max: 16, step: 1, default: 9 }, yearControl("all")],
    dataNotes: b(`${MOVES_NOTE.zh} 国家落在质心；同一对起止点自动累加；只画前 N 条，图例写明其余几条、合计多少。`, `${MOVES_NOTE.en} Countries snap to centroids; rows of the same pair are summed; only the top N are drawn and the legend says how many more and their total.`),
  },
  migration: {
    id: "migration",
    layerClass: "MigrationLayer",
    view: WORLD,
    fields: odFields,
    options: [...odOptions, { name: "netScheme", type: '"teal-coral" | "ocean-ember" | "mint-magenta"', default: '"teal-coral"', description: b("净流入（暖）和净流出（冷）的发散色带", "Diverging scheme: net inflow warm, outflow cool") }],
    controls: [themeControl, langControl, yearControl(String(YEARS[YEARS.length - 1])), { key: "netScheme", label: b("净流量色带", "Net scheme"), kind: "select", options: DIV_SCHEMES, default: "teal-coral" }, topControl],
    dataNotes: b(`${MOVES_NOTE.zh} 线从起点很淡渐变到终点很浓，箭头指向目的地；端点圆的颜色和大小是净流入（暖色）或净流出（冷色）。切换年份就是逐年播放。`, `${MOVES_NOTE.en} Lines fade in from origin to destination with an arrow; endpoint circles show net inflow (warm) or outflow (cool) by colour and size. Switching years plays the series.`),
  },
  particles: {
    id: "particles",
    layerClass: "ParticlesLayer",
    view: WORLD,
    fields: [
      { name: "from / to", type: "Place", required: false, description: b("两地（用弧线连起来）", "Two places, joined by an arc") },
      { name: "path", type: "[lat, lng][]", required: false, description: b("或者一条路线（沿大圆）", "Or a route (great circles)") },
      { name: "value", type: "number", required: true, description: b("流量：粒子数与它成正比", "Flow: particle count is proportional") },
      { name: "name / id", type: "string", required: false, description: b("提示框标题 / 高亮键", "Tooltip title / highlight key") },
    ],
    options: [
      { name: "maxParticles", type: "number", default: "26", description: b("最大一条路径上的粒子数", "Particles on the biggest path") },
      { name: "totalCap", type: "number", default: "600", description: b("所有路径的粒子总数上限", "Cap over all paths") },
      { name: "speed", type: "number", default: "60", description: b("速度（像素/秒）", "Speed, px per second") },
      { name: "size", type: "number", default: "1.8", description: b("粒子半径（像素）", "Particle radius, px") },
      { name: "guides", type: "boolean", default: "true", description: b("底下画淡淡的路径", "Faint guide line under particles") },
    ],
    controls: [themeControl, langControl, { key: "maxParticles", label: b("最多粒子", "Max particles"), kind: "range", min: 6, max: 60, step: 2, default: 26 }, { key: "speed", label: b("速度", "Speed"), kind: "range", min: 20, max: 160, step: 10, default: 60 }, { key: "guides", label: b("路径底线", "Guide lines"), kind: "toggle", default: true }],
    dataNotes: b("演示数据是示例：机构坐标真实，论文数是虚构的。动画用共享的节流 rAF 循环，页面隐藏时暂停；“减少动态效果”、导出 PNG 和缩略图里画一帧静止的粒子。", "Demo data is a sample: real institutions, invented paper counts. Animation uses the shared throttled rAF loop and pauses in hidden tabs; reduced motion, PNG export and thumbnails get one frozen particle frame."),
  },
  path: {
    id: "path",
    layerClass: "PathLayer",
    view: { center: [8, 118], zoom: 2 },
    fields: [{ name: "coords", type: "[lat, lng][]", required: true, description: b("途经点；每一段都沿大圆", "Vertices; each leg follows the great circle") }, { name: "name", type: "string", required: false, description: b("名字，用在距离标签和图例", "Name, for the distance label and legend") }, { name: "color", type: "string", required: false, description: b("颜色", "Colour") }],
    options: [
      { name: "width", type: "number", default: "2.6", description: b("线宽（像素）", "Line width, px") },
      { name: "gradient", type: "boolean", default: "true", description: b("沿线由浅到深", "Colour deepens along the line") },
      { name: "arrowEvery", type: "number", default: "140", description: b("每隔多少像素画一个方向箭头；0 只在终点", "Arrow every N px; 0 only at the end") },
      { name: "distance", type: "boolean", default: "true", description: b("中点写大圆距离（geodesicKm）", "Great-circle distance label at the middle (geodesicKm)") },
      { name: "units", type: '"km" | "mi"', default: '"km"', description: b("距离单位", "Distance unit") },
      { name: "dashed", type: "boolean", default: "false", description: b("虚线", "Dashed line") },
    ],
    controls: [themeControl, langControl, { key: "gradient", label: b("沿线渐变", "Gradient"), kind: "toggle", default: true }, { key: "arrowEvery", label: b("箭头间距", "Arrow spacing"), kind: "range", min: 0, max: 300, step: 20, default: 140 }, { key: "units", label: b("单位", "Units"), kind: "select", options: [{ value: "km", label: b("公里", "km") }, { value: "mi", label: b("英里", "miles") }], default: "km" }, { key: "dashed", label: b("虚线", "Dashed"), kind: "toggle", default: false }],
    dataNotes: b("机场坐标真实。东京—旧金山跨过 180° 经线：经度连续展开，线不会横穿整个地图；底图本身不跨 180° 重复绘制，所以旧金山一端落在底图右侧之外。距离是大圆距离（球面，地球半径 6371 km），不是实际航程。", "Real airport coordinates. Tokyo–San Francisco crosses the 180° meridian: longitudes are unwrapped so the line never jumps across the map; the basemap itself is not repeated past 180°, so the San Francisco end sits beyond its right edge. Distances are great-circle (sphere, R = 6371 km), not flown distance."),
  },
  itinerary: {
    id: "itinerary",
    layerClass: "ItineraryLayer",
    view: { center: [32, 34], zoom: 2 },
    fields: [{ name: "lat / lng", type: "number", required: true, description: b("站点位置", "Stop location") }, { name: "label", type: "string", required: true, description: b("站点名", "Stop name") }, { name: "t", type: "string", required: false, description: b("时间标签", "Time label") }],
    options: [
      { name: "active", type: "number | null", default: "null", description: b("高亮到第几站（从 0 开始），之后的变淡；可由时间轴驱动", "Highlight up to this stop (0-based), dim the rest; drive it from a timeline") },
      { name: "times", type: "boolean", default: "true", description: b("站名下写时间", "Time under each stop name") },
      { name: "dashed", type: "boolean", default: "false", description: b("虚线连接", "Dashed legs") },
      { name: "color / scheme", type: "string", default: '"neon"', description: b("颜色", "Colour") },
    ],
    controls: [themeControl, langControl, { key: "active", label: b("走到第几站", "Up to stop"), kind: "range", min: 1, max: TRIP.length, step: 1, default: TRIP.length }, { key: "times", label: b("时间标签", "Times"), kind: "toggle", default: true }, { key: "dashed", label: b("虚线", "Dashed"), kind: "toggle", default: false }],
    dataNotes: b("城市坐标真实，行程和日期是虚构的。站点按数据顺序编号，起点和终点多一圈外环；提示框给出距上一站的大圆距离。", "Real city coordinates, invented trip and dates. Stops are numbered in data order; start and end get an outer ring; the tooltip gives the great-circle distance from the previous stop."),
  },
  track: {
    id: "track",
    layerClass: "TrackLayer",
    view: { center: [10, 120], zoom: 2 },
    fields: [{ name: "lat / lng", type: "number", required: true, description: b("位置", "Position") }, { name: "t", type: "number", required: true, description: b("时间（毫秒、秒或任意递增数）；按时间插值", "Time (ms, s or any increasing number); interpolated by time") }],
    options: [
      { name: "progress", type: "number | null", default: "null", description: b("播放位置 0–1；null 时循环播放，给数字就停在那里（拖动）", "Playback 0–1; null loops, a number freezes the head there (scrub)") },
      { name: "duration", type: "number", default: "8", description: b("一圈播放的秒数", "Seconds per loop") },
      { name: "tail", type: "number", default: "0.25", description: b("尾迹长度（占全程比例）", "Tail length, share of the track") },
      { name: "route", type: "boolean", default: "true", description: b("底下画淡淡的全程", "Faint full route underneath") },
      { name: "formatTime", type: "(t) => string", default: "String", description: b("时间格式化", "Time formatter") },
    ],
    controls: [themeControl, langControl, { key: "duration", label: b("一圈秒数", "Loop seconds"), kind: "range", min: 3, max: 20, step: 1, default: 8 }, { key: "tail", label: b("尾迹长度", "Tail"), kind: "range", min: 0.05, max: 0.6, step: 0.05, default: 0.25 }],
    dataNotes: b("航点坐标真实，时间是虚构的。地图下方有播放/暂停和拖动条（演示页自带的控件，库里对应 progress 选项）；“减少动态效果”时直接显示全程静态线。", "Real waypoints, invented times. Below the map: play/pause and a scrub bar (the demo's own control; in the library it is the progress option). With reduced motion the whole route is shown as a static line."),
  },
};

const odRows = (s: Record<string, unknown>, filterYear: boolean) => {
  const list = filterYear && s.year !== "all" ? RESEARCHER_MOVES.filter((r) => String(r[3]) === s.year) : RESEARCHER_MOVES;
  return rows(list, ([o, d, v, y]) => `{ origin: ${q(o)}, dest: ${q(d)}, value: ${v}, year: ${y} }`, list.length);
};

export const EXAMPLES_B3: Record<string, ExampleFn> = {
  "od-flows": (s, api) => `${HEADER(["OdFlowsLayer"])}
// Sample data: real countries, invented counts. origin / dest: country code, name, or { lat, lng, name }.
const data = [
${odRows(s, false)}
];

${hostBlock(s, api.view)}

map.addLayer(
  new OdFlowsLayer({
    data,
    top: ${s.top}, // draw the biggest N; the rest are totalled in the legend
    mode: ${q(s.mode)}, // "both" (side by side) | "net"
    maxWidth: ${s.maxWidth}, // px, sqrt scale
    year: ${s.year === "all" ? "null" : s.year}, // null = all years summed
    title: "研究人员流动",
    unit: "人",
  }),
);
${FOOTER}`,
  migration: (s, api) => `${HEADER(["MigrationLayer"])}
// Sample data: real countries, invented counts per year.
const data = [
${odRows(s, false)}
];

${hostBlock(s, api.view)}

const layer = map.addLayer(
  new MigrationLayer({
    data,
    year: ${s.year === "all" ? "null" : s.year}, // play years with layer.setOptions({ year })
    netScheme: ${q(s.netScheme)}, // net inflow warm, outflow cool
    top: ${s.top},
    title: "研究人员迁移",
    unit: "人",
  }),
);
// e.g. step through the years: let y = ${YEARS[0]}; setInterval(() => layer.setOptions({ year: (y = y === ${YEARS[YEARS.length - 1]} ? ${YEARS[0]} : y + 1) }), 1500);
void layer;
${FOOTER}`,
  particles: (s, api) => `${HEADER(["ParticlesLayer"])}
// Sample data: real institutions, invented paper counts.
const data = [
${rows(PAPER_FLOWS, ([f, t, v]) => {
  const A = inst(f);
  const B = inst(t);
  return `{ name: ${q(`${f} → ${t}`)}, from: { lat: ${A[1]}, lng: ${A[2]}, name: ${q(f)} }, to: { lat: ${B[1]}, lng: ${B[2]}, name: ${q(t)} }, value: ${v} }`;
}, PAPER_FLOWS.length)}
];

${hostBlock(s, api.view)}

map.addLayer(
  new ParticlesLayer({
    data,
    maxParticles: ${s.maxParticles}, // on the biggest path; others in proportion
    totalCap: 600,
    speed: ${s.speed}, // px per second
    size: 1.8,
    guides: ${s.guides},
    title: "合作论文",
    unit: "篇",
  }),
);
${FOOTER}`,
  path: (s, api) => `${HEADER(["PathLayer"])}
// Real airport coordinates. Each leg follows the great circle; the 180° meridian is crossed continuously.
const routes = [
${rows(ROUTES, ([zh, , coords]) => `{ name: ${q(zh)}, coords: ${q(coords)} as [number, number][] }`, ROUTES.length)}
];

${hostBlock(s, api.view)}

map.addLayer(
  new PathLayer({
    data: routes,
    width: 2.6,
    gradient: ${s.gradient}, // colour deepens toward the end
    arrowEvery: ${s.arrowEvery}, // px between arrows; 0 = only at the end
    distance: true, // great-circle distance label
    units: ${q(s.units)}, // "km" | "mi"
    dashed: ${s.dashed},
  }),
);
${FOOTER}`,
  itinerary: (s, api) => `${HEADER(["ItineraryLayer"])}
// Real coordinates, invented trip.
const stops = [
${rows(TRIP, ([zh, , lat, lng, t]) => `{ label: ${q(zh)}, lat: ${lat}, lng: ${lng}, t: ${q(t)} }`, TRIP.length)}
];

${hostBlock(s, api.view)}

map.addLayer(
  new ItineraryLayer({
    data: stops,
    active: ${Number(s.active) - 1}, // 0-based: later stops are dimmed (drive it from a timeline)
    times: ${s.times},
    dashed: ${s.dashed},
    title: "2024 学术行程",
  }),
);
${FOOTER}`,
  track: (s, api) => `${HEADER(["TrackLayer"])}
// Real waypoints, invented times (hours since departure).
const points = [
${rows(FLIGHT, ([lat, lng, t]) => `{ lat: ${lat}, lng: ${lng}, t: ${t} }`, FLIGHT.length)}
];

${hostBlock(s, api.view)}

const track = map.addLayer(
  new TrackLayer({
    data: points,
    progress: null, // null = play on a loop; 0–1 freezes the head (pause / scrub)
    duration: ${s.duration}, // seconds per loop
    tail: ${s.tail}, // share of the track
    formatTime: (t) => \`+\${t.toFixed(1)} h\`,
    title: "科考航线",
  }),
);
// Pause at 40%: track.setOptions({ progress: 0.4 }); resume: track.setOptions({ progress: null });
void track;
${FOOTER}`,
};
