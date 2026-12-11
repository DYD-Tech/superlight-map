import { traceFeatures } from "../core/basemapCanvas";
import { alpha } from "../core/color";
import type { Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { Projector } from "../map/flow/types";
import type { Point } from "../map/flow/types";
import { landGeo } from "../map/geoBasemap";
import type { CornerPosition } from "./inset";
import { fontAt, roundedRect } from "./shared";

export interface MinimapOptions {
  id?: string;
  /** Corner. Default "bottom-right". */
  position?: CornerPosition;
  /** Width of the open minimap, px (height follows the world's 2:1 aspect, latitudes ±70). Default 200. */
  width?: number;
  /** Start collapsed to a small button. Default true. */
  collapsed?: boolean;
  /** Margin from the container edge, px. Default 12 (bottom corners clear the attribution). */
  margin?: number;
}

/** Host shape `attach` needs (SuperlightMap satisfies it). */
export interface MinimapHost {
  on(event: "click", cb: (hit: HitResult) => void): () => void;
  getLeafletMap(): { panTo(latlng: [number, number]): unknown };
}

const LAT_SPAN = 70;
const yOf = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360));
const Y_TOP = yOf(LAT_SPAN + 12);
const Y_BOTTOM = yOf(-LAT_SPAN + 5);

/**
 * 小地图 Minimap: a simplified world map in a corner with the main view's
 * extent drawn as a box. Collapsed to a button by default; click the button
 * to open it, click on the minimap to jump there (call `attach(map)` on a
 * SuperlightMap to wire the clicks). Works on the Web Mercator engines
 * (Leaflet, still).
 */
export class MinimapLayer extends BaseLayer<MinimapOptions> {
  readonly type = "minimap";
  private box = { x: 0, y: 0, w: 0, h: 0 };
  private lang: Lang = "zh";

  constructor(options: MinimapOptions = {}) {
    super(options, "minimap");
  }

  isCollapsed(): boolean {
    return this.options.collapsed !== false;
  }

  toggle(open = this.isCollapsed()): void {
    this.setOptions({ collapsed: !open });
  }

  /** Wire clicks: the button toggles, a click on the open minimap pans the map there. Returns an unsubscribe function. */
  attach(map: MinimapHost): () => void {
    return map.on("click", (hit) => {
      if (hit.layerId !== this.id) return;
      if (hit.key === "toggle") this.toggle();
      else if (hit.key === "jump") {
        const at = hit.datum as { lat: number; lng: number };
        map.getLeafletMap().panTo([at.lat, at.lng]);
      }
    });
  }

  /** Main-view extent [[south, west], [north, east]] from a Web Mercator projector of a `width` × `height` view. */
  static viewExtent(project: Projector, width: number, height: number): [[number, number], [number, number]] {
    const o = project(0, 0);
    const world = (project(0, 90).x - o.x) * 4;
    const lng = (x: number) => ((x - o.x) / world) * 360;
    const lat = (y: number) => (Math.atan(Math.sinh((-(y - o.y) / world) * 2 * Math.PI)) * 180) / Math.PI;
    return [[lat(height), lng(0)], [lat(0), lng(width)]];
  }

  private frame(width: number, height: number) {
    const o = this.options;
    const m = o.margin ?? 12;
    const pos = o.position ?? "bottom-right";
    const bottomPad = pos.startsWith("bottom") ? 14 : 0;
    const [w, h] = this.isCollapsed() ? [this.lang === "zh" ? 70 : 84, 24] : [Math.min(o.width ?? 200, width * 0.4), 0];
    const hh = h || (w * (Y_TOP - Y_BOTTOM)) / (2 * Math.PI);
    return { x: pos.endsWith("left") ? m : width - w - m, y: pos.startsWith("top") ? m : height - hh - m - bottomPad, w, h: hh };
  }

  draw(c: LayerContext): void {
    const { ctx } = c;
    this.lang = c.lang;
    const zh = c.lang === "zh";
    const box = (this.box = this.frame(c.width, c.height));
    ctx.save();
    ctx.beginPath();
    roundedRect(ctx, box.x, box.y, box.w, box.h, 5);
    ctx.fillStyle = c.light ? "#ffffff" : c.theme.basemap.sea;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = c.light ? alpha(c.base.ink, 0.45) : alpha(c.base.accent, 0.6);
    ctx.stroke();
    if (this.isCollapsed()) {
      ctx.font = fontAt(c.base.fontStrong, 600, 11);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = c.base.ink;
      ctx.fillText(zh ? "▸ 定位图" : "▸ Minimap", box.x + box.w / 2, box.y + box.h / 2 + 0.5);
      ctx.restore();
      return;
    }
    const sx = box.w / 360;
    const sy = box.h / (Y_TOP - Y_BOTTOM);
    const inner: Projector = (lat, lng) => ({ x: box.x + (lng + 180) * sx, y: box.y + (Y_TOP - yOf(lat)) * sy });
    ctx.beginPath();
    roundedRect(ctx, box.x, box.y, box.w, box.h, 5);
    ctx.clip();
    ctx.beginPath();
    traceFeatures(ctx, landGeo.features, inner, true);
    ctx.fillStyle = c.light ? alpha(c.base.ink, 0.22) : alpha(c.base.accent, 0.3);
    ctx.fill("evenodd" as never);
    if (c.engine !== "projected") {
      const [[s, w], [n, e]] = MinimapLayer.viewExtent(c.project, c.width, c.height);
      const a = inner(Math.min(n, 85), w);
      const b = inner(Math.max(s, -85), e);
      const vw = Math.max(4, b.x - a.x);
      const vh = Math.max(4, b.y - a.y);
      ctx.fillStyle = alpha(c.base.accent, 0.16);
      ctx.fillRect(a.x, a.y, vw, vh);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = c.base.accent;
      ctx.beginPath();
      ctx.rect(a.x, a.y, vw, vh);
      ctx.stroke();
    }
    ctx.restore();
    // Close button.
    ctx.save();
    ctx.font = fontAt(c.base.fontStrong, 600, 10);
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillStyle = c.base.ink;
    ctx.fillText("×", box.x + box.w - 4, box.y + 2);
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    const b = this.box;
    if (p.x < b.x || p.x > b.x + b.w || p.y < b.y || p.y > b.y + b.h) return null;
    const zh = this.lang === "zh";
    if (this.isCollapsed() || (p.x > b.x + b.w - 16 && p.y < b.y + 16))
      return { layerId: this.id, key: "toggle", title: this.isCollapsed() ? (zh ? "展开定位图" : "Open the minimap") : zh ? "收起定位图" : "Close the minimap" };
    const lng = ((p.x - b.x) / b.w) * 360 - 180;
    const y = Y_TOP - ((p.y - b.y) / b.h) * (Y_TOP - Y_BOTTOM);
    const lat = (Math.atan(Math.sinh(y)) * 180) / Math.PI;
    return {
      layerId: this.id,
      key: "jump",
      title: zh ? "点击跳到这里" : "Click to jump here",
      rows: [[zh ? "位置" : "Position", `${lat.toFixed(1)}°, ${lng.toFixed(1)}°`]],
      datum: { lat, lng },
    };
  }

  legend(): null {
    return null;
  }
}
