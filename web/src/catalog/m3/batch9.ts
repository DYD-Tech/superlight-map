/** M3 batch 9: extrusion, hillshade, vector field. Pure data (no library imports). */
import { COUNTRY_PAPERS } from "../../data/demoData";
import { WIND_VORTICES } from "../../data/m3Data";
import { b, langControl, themeControl, q, rows, HEADER, hostBlock, FOOTER, SEQ_SCHEMES, type ChartApi } from "../apiKit";
import type { ExampleFn } from "../m2/batch1";

export const EXTRUSION_VIEW = { center: [30, 15] as [number, number], zoom: 2 };
export const HILLSHADE_VIEW = { center: [32, 70] as [number, number], zoom: 3 };
export const WIND_VIEW = { center: [20, 0] as [number, number], zoom: 2 };

export const API_B9: Record<string, ChartApi> = {
  extrusion: {
    id: "extrusion",
    layerClass: "ExtrusionLayer",
    view: EXTRUSION_VIEW,
    fields: [
      { name: "code", type: "string | number", required: true, description: b("国家：ISO 两位、三位、数字码或中英文名", "Country: ISO alpha-2 / alpha-3 / numeric, English or Chinese name") },
      { name: "value", type: "number", required: true, description: b("数值：决定柱高和颜色", "Value: sets height and colour") },
    ],
    options: [
      { name: "maxHeight", type: "number", default: "70", description: b("最大值的柱高（像素），即高度上限", "Height of the largest value, px (the cap)") },
      { name: "extrude", type: "boolean", default: "true", description: b("倾斜立体视图；false 是同色的 2D 备选视图", "Oblique 3D view; false is the flat 2D alternative with the same colours") },
      { name: "scale", type: '"linear" | "sqrt"', default: '"linear"', description: b("高度与数值成正比，或按平方根（压低一家独大）", "Height proportional to value, or by square root (tames one giant)") },
      { name: "scheme", type: '"aurora" | "ocean" | "violet" | "ember"', default: '"aurora" (暗) / "ocean" (纸)', description: b("顶面颜色", "Top colour") },
      { name: "opacity / title / unit", type: "number / string / string", default: "0.95", description: b("不透明度；图例标题；单位", "Opacity; legend title; unit") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "extrude", label: b("立体（关掉是 2D 视图）", "3D (off: 2D view)"), kind: "toggle", default: true },
      { key: "maxHeight", label: b("高度上限", "Height cap"), kind: "range", min: 20, max: 120, step: 5, default: 70 },
      { key: "scale", label: b("高度比例", "Height scale"), kind: "select", options: [{ value: "linear", label: b("线性", "Linear") }, { value: "sqrt", label: b("平方根", "Square root") }], default: "sqrt" },
      { key: "scheme", label: b("色带", "Scheme"), kind: "select", options: SEQ_SCHEMES, default: "aurora" },
    ],
    dataNotes: b(
      "演示数据是示例：国家真实，论文数是虚构的。在平面地图上把国家轮廓向上抬成棱柱（斜视效果，不改变底图），从北到南（从后到前）绘制；只画朝向观察者的侧面，侧面按朝向分明暗（光从左上来）。高身柱子会挡住后面的国家，面积大的国家显得更重：精确比较请切到 2D 视图（同一套颜色）。",
      "Demo data is a sample: real countries, invented papers. Country outlines are raised into prisms on the flat map (an oblique look; the basemap is unchanged), drawn north to south (back to front); only faces turned to the viewer are drawn, shaded by facing (light from the upper left). Tall prisms hide countries behind them and large countries look heavier: switch to the 2D view (same colours) for exact comparison.",
    ),
  },
  hillshade: {
    id: "hillshade",
    layerClass: "HillshadeLayer",
    view: HILLSHADE_VIEW,
    fields: [{ name: "dem", type: "DemGrid", required: true, description: b("高程栅格：worldElevation1d() 来自 superlight-map/data/elevation，或你自己的 { width, height, west, east, north, south, values }", "Elevation grid: worldElevation1d() from superlight-map/data/elevation, or your own { width, height, west, east, north, south, values }") }],
    options: [
      { name: "azimuth / altitude", type: "number", default: "315 / 45", description: b("光源方向（从北顺时针）和高度角", "Light direction (clockwise from north) and altitude") },
      { name: "exaggeration", type: "number", default: "40", description: b("垂直夸张：1° 网格很平缓，需要放大", "Vertical exaggeration: a 1° grid is very smooth and needs it") },
      { name: "opacity", type: "number", default: "0.55 / 0.45", description: b("明暗强度（暗 / 纸）", "Strength of light and shadow (dark / paper)") },
      { name: "tint / scheme", type: "boolean / string", default: 'false / "ember"', description: b("按海拔着色（分层设色）", "Hypsometric tint by elevation") },
      { name: "levels", type: "number", default: "14", description: b("明暗级数；同级的相邻格子合并成一个矩形", "Shade levels; runs of equal level are merged into one rect") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "azimuth", label: b("光源方向", "Light direction"), kind: "range", min: 0, max: 345, step: 15, default: 315 },
      { key: "altitude", label: b("光源高度角", "Light altitude"), kind: "range", min: 15, max: 75, step: 5, default: 45 },
      { key: "exaggeration", label: b("垂直夸张", "Exaggeration"), kind: "range", min: 10, max: 100, step: 5, default: 40 },
      { key: "tint", label: b("分层设色", "Elevation tint"), kind: "toggle", default: false },
    ],
    dataNotes: b(
      "高程是真实数据：GMT earth_relief_01d（SRTM15+ V2.7，Tozer 等 2019），1° 网格（361 × 181，经过约 300 km 高斯平滑），海洋记为 0，按平方根量化成 8 位，约 90 KB，单独从 superlight-map/data/elevation 引入，不进主入口。晕渲用 Horn 方法计算坡度和坡向，按格子缓存；只画相对平地的明暗（亮处加光、暗处加影），所以在暗色主题上也协调。1° 网格适合世界和大洲尺度，放大后会出现方块，看不到具体山峰。",
      "Elevation is real data: GMT earth_relief_01d (SRTM15+ V2.7, Tozer et al. 2019) on a 1° grid (361 × 181, Gaussian-smoothed over about 300 km); sea is 0, quantized to 8 bits on a square-root scale, about 90 KB, imported separately from superlight-map/data/elevation and kept out of the main entry. Shading uses Horn's slope and aspect and is cached per grid; only light and shadow relative to flat ground are painted, so it suits the dark themes. A 1° grid suits world and continent scale; zoomed in it gets blocky and shows no individual peaks.",
    ),
  },
  "vector-field": {
    id: "vector-field",
    layerClass: "VectorFieldLayer",
    view: WIND_VIEW,
    fields: [{ name: "field", type: "VectorGrid", required: true, description: b("u/v 网格：{ width, height, west, east, north, south, u, v }，u 向东、v 向北，行从北到南", "u/v grid: { width, height, west, east, north, south, u, v }; u eastward, v northward, rows north → south") }],
    options: [
      { name: "particles", type: "number", default: "1800", description: b("动画粒子数（上限 6000）", "Animated particles (capped at 6000)") },
      { name: "speed / trail", type: "number", default: "6 / 16", description: b("屏幕速度（像素/秒/单位）；尾迹帧数", "Screen speed (px/s per unit); trail length in frames") },
      { name: "spacing", type: "number", default: "26", description: b("静态流线间距（像素）", "Static streamline spacing, px") },
      { name: "scheme / maxSpeed", type: "string / number", default: '"aurora" / field max', description: b("按速度的单色渐变；最亮色对应的速度", "Sequential colours by speed; speed of the brightest colour") },
      { name: "lineWidth / unit", type: "number / string", default: '1.2 / "m/s"', description: b("线宽；单位", "Line width; unit") },
    ],
    controls: [
      themeControl,
      langControl,
      { key: "particles", label: b("粒子数", "Particles"), kind: "range", min: 400, max: 5000, step: 200, default: 1800 },
      { key: "speed", label: b("速度", "Speed"), kind: "range", min: 2, max: 12, step: 1, default: 6 },
      { key: "trail", label: b("尾迹", "Trail"), kind: "range", min: 4, max: 30, step: 1, default: 16 },
      { key: "scheme", label: b("色带", "Scheme"), kind: "select", options: SEQ_SCHEMES, default: "aurora" },
    ],
    dataNotes: b(
      "演示数据是合成的，不是天气数据：2.5° 网格上的解析风场（西风急流、信风、几个涡旋和经向波动）。Leaflet 上粒子沿场线流动并留下渐隐尾迹（按速度和尾迹年龄分桶，每帧只描几十次线）；静态图和“减少动态”时改为等间距流线加箭头。粒子数有上限，网格很大或粒子很多时应改走 WebGL（还没有做）。",
      "Demo data is SYNTHETIC, not weather data: an analytic wind field on a 2.5° grid (westerly jets, trade winds, a few vortices and meridional waves). On Leaflet particles drift along the field with fading trails (bucketed by speed and trail age, a few dozen strokes per frame); the still engine and reduced motion show evenly spaced streamlines with arrowheads. Particles are capped; very large grids or particle counts belong on WebGL (not built yet).",
    ),
  },
};

const WIND_SRC = `// Sample data: a SYNTHETIC wind-like field (m/s) on a 2.5° grid — not weather data.
// In a real app, pass your own u/v grid (e.g. decoded from GFS).
const VORTICES: [number, number, number, number][] = [
${rows(WIND_VORTICES, (r) => q(r), WIND_VORTICES.length)}
];
function windField() {
  const W = 145;
  const H = 73;
  const u = new Float32Array(W * H);
  const v = new Float32Array(W * H);
  for (let j = 0; j < H; j++) {
    const lat = 90 - j * 2.5;
    const a = Math.abs(lat);
    for (let i = 0; i < W; i++) {
      const lng = -180 + i * 2.5;
      let uu = 22 * Math.exp(-(((a - 45) / 11) ** 2)) - 7 * Math.exp(-(((a - 14) / 8) ** 2)); // jets, trades
      let vv = 7 * Math.sin((lng * 4 * Math.PI) / 180 + lat / 20) * Math.exp(-(((a - 48) / 12) ** 2)); // waves
      for (const [la, ln, s, r] of VORTICES) {
        let dx = lng - ln;
        if (dx > 180) dx -= 360;
        if (dx < -180) dx += 360;
        dx *= Math.cos((lat * Math.PI) / 180);
        const dy = lat - la;
        const d = Math.hypot(dx, dy);
        if (d < 1e-6) continue;
        const f = s * (d / r) * Math.exp(0.5 * (1 - (d / r) ** 2));
        uu += (-dy / d) * f;
        vv += (dx / d) * f;
      }
      u[j * W + i] = uu;
      v[j * W + i] = vv;
    }
  }
  return { width: W, height: H, west: -180, east: 180, north: 90, south: -90, u, v };
}`;

export const EXAMPLES_B9: Record<string, ExampleFn> = {
  extrusion: (s, api) => `${HEADER(["ExtrusionLayer"])}
// Sample data: real countries, invented paper counts.
const countries = [
${rows(COUNTRY_PAPERS, ([code, value]) => `{ code: ${q(code)}, value: ${value} }`, COUNTRY_PAPERS.length)}
];

${hostBlock(s, api.view)}

map.addLayer(
  new ExtrusionLayer({
    data: countries,
    extrude: ${s.extrude}, // false = the flat 2D alternative (same colours)
    maxHeight: ${s.maxHeight}, // px for the largest value (the cap)
    scale: ${q(s.scale)}, // "linear" | "sqrt"
    scheme: ${q(s.scheme)},
    title: "合作论文数",
    unit: "篇",
  }),
);
${FOOTER}`,
  hillshade: (s, api) => `${HEADER(["HillshadeLayer"])}
// The elevation pack is a separate entry (about 90 KB), not part of the main bundle.
import { worldElevation1d } from "superlight-map/data/elevation";

${hostBlock(s, api.view)}

map.addLayer(
  new HillshadeLayer({
    dem: worldElevation1d(), // 1° world grid, GMT earth_relief_01d (SRTM15+)
    azimuth: ${s.azimuth}, // light from (degrees clockwise from north)
    altitude: ${s.altitude}, // sun altitude, degrees
    exaggeration: ${s.exaggeration}, // vertical exaggeration
    tint: ${s.tint}, // hypsometric tint under the shading
  }),
);
${FOOTER}`,
  "vector-field": (s, api) => `${HEADER(["VectorFieldLayer"])}
${WIND_SRC}

${hostBlock(s, api.view)}

map.addLayer(
  new VectorFieldLayer({
    field: windField(),
    particles: ${s.particles}, // animated particles (capped at 6000)
    speed: ${s.speed}, // px per second per m/s
    trail: ${s.trail}, // frames
    scheme: ${q(s.scheme)},
    title: "风速（合成）",
  }),
);
${FOOTER}`,
};
