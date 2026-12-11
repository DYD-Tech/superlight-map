import { alpha } from "../core/color";
import { formatValue, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { categoricalColors, DEFAULT_CATEGORICAL, schemeColors } from "../core/schemes";
import { arcControl, cumulative, along, distanceToPolyline, quadPoints, sideControl } from "../map/flow/geometry";
import type { Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";
import { arrowHead, resolvePlace, strokePolyline, type Place } from "./routeShared";
import { fontAt } from "./shared";

export interface OdDatum {
  /** Origin: country code / name, or { lat, lng, name }. */
  origin: Place;
  dest: Place;
  value: number;
  /** Optional year, for filtering with `year`. */
  year?: number;
  [field: string]: unknown;
}

export interface OdFlowsOptions {
  id?: string;
  data: OdDatum[];
  /** Draw only the biggest N flows; the rest are summed in the legend note. Default 20. */
  top?: number;
  /** "both": the two directions side by side; "net": one line per pair, net direction. Default "both". */
  mode?: "both" | "net";
  /** Width of the biggest flow in px (sqrt scale). Default 9. */
  maxWidth?: number;
  minWidth?: number;
  /** Arc curvature. Default 0.18. */
  curvature?: number;
  color?: string;
  scheme?: string;
  /** Only rows of this year (when rows have `year`). */
  year?: number | null;
  /** Label the endpoints of the biggest flows. Default true. */
  labels?: boolean;
  title?: string;
  unit?: string;
  /** "flow" (OD flows, one colour) or "migration" (gradient arrows, net in/out circles). Set by the subclass. */
  style?: "flow" | "migration";
  /** Diverging scheme for net in/out (migration style). Default "teal-coral". */
  netScheme?: string;
}

interface Flow {
  key: string;
  from: { lat: number; lng: number; key: string; name: string };
  to: { lat: number; lng: number; key: string; name: string };
  value: number;
  pts: Point[];
  width: number;
}

/**
 * OD 流向图 Origin–destination flows: rows of origin, destination and value,
 * summed per pair (countries snap to centroids), only the top N drawn, width
 * on a sqrt scale, both directions side by side or the net flow.
 */
export class OdFlowsLayer extends BaseLayer<OdFlowsOptions> {
  readonly type: string = "od-flows";
  protected flows: Flow[] = [];
  protected nodes: { key: string; name: string; x: number; y: number; r: number; net: number; inflow: number; outflow: number }[] = [];
  protected rest = { count: 0, value: 0 };
  protected lang: Lang = "zh";

  constructor(options: OdFlowsOptions, prefix = "od-flows") {
    super(options, prefix);
  }

  /** Aggregated pairs (directed, or net when mode is "net"), biggest first. */
  pairs(lang: Lang = this.lang): { from: NonNullable<ReturnType<typeof resolvePlace>>; to: NonNullable<ReturnType<typeof resolvePlace>>; value: number }[] {
    const o = this.options;
    const map = new Map<string, { from: NonNullable<ReturnType<typeof resolvePlace>>; to: NonNullable<ReturnType<typeof resolvePlace>>; value: number }>();
    for (const d of o.data) {
      if (o.year != null && d.year !== undefined && d.year !== o.year) continue;
      if (!(d.value > 0)) continue;
      const from = resolvePlace(d.origin, lang);
      const to = resolvePlace(d.dest, lang);
      if (!from || !to || from.key === to.key) continue;
      const k = `${from.key}>${to.key}`;
      const e = map.get(k) ?? { from, to, value: 0 };
      e.value += d.value;
      map.set(k, e);
    }
    let list = [...map.values()];
    if ((o.mode ?? "both") === "net") {
      const net = new Map<string, (typeof list)[number]>();
      for (const e of list) {
        const rk = `${e.to.key}>${e.from.key}`;
        if (net.has(rk)) continue;
        const back = map.get(rk)?.value ?? 0;
        const v = e.value - back;
        if (v > 0) net.set(`${e.from.key}>${e.to.key}`, { ...e, value: v });
        else if (v < 0) net.set(rk, { from: e.to, to: e.from, value: -v });
      }
      list = [...net.values()];
    }
    return list.sort((a, b) => b.value - a.value);
  }

  protected baseColor(light: boolean): string {
    return this.options.color ?? categoricalColors(this.options.scheme ?? DEFAULT_CATEGORICAL, 2, light ? "light" : "dark")[1];
  }

  draw(c: LayerContext): void {
    const { ctx, project, width, height, base } = c;
    this.lang = c.lang;
    const o = this.options;
    const migration = o.style === "migration";
    const all = this.pairs(c.lang);
    const top = all.slice(0, o.top ?? 20);
    this.rest = { count: all.length - top.length, value: all.slice(top.length).reduce((s, e) => s + e.value, 0) };
    const max = top[0]?.value ?? 1;
    const maxW = o.maxWidth ?? 9;
    const minW = o.minWidth ?? 1;
    const color = this.baseColor(c.light);
    const both = (o.mode ?? "both") === "both";
    const keys = new Set(top.map((e) => `${e.from.key}>${e.to.key}`));
    this.flows = top.map((e) => {
      const a = project(e.from.lat, e.from.lng);
      const b = project(e.to.lat, e.to.lng);
      // Two-way pairs: each direction bows to its own side so they run side by side.
      const twoWay = both && keys.has(`${e.to.key}>${e.from.key}`);
      const ctrl = twoWay ? sideControl(a, b, o.curvature ?? 0.18) : arcControl(a, b, o.curvature ?? 0.18);
      return { key: `${e.from.key}>${e.to.key}`, from: e.from, to: e.to, value: e.value, pts: quadPoints(a, ctrl, b, 40), width: Math.max(minW, Math.sqrt(e.value / max) * maxW) };
    });
    // Nodes: net in/out per endpoint.
    const nodeMap = new Map<string, { key: string; name: string; lat: number; lng: number; inflow: number; outflow: number }>();
    for (const f of this.flows) {
      for (const [p, dir] of [[f.from, "out"], [f.to, "in"]] as const) {
        const n = nodeMap.get(p.key) ?? { key: p.key, name: p.name, lat: p.lat, lng: p.lng, inflow: 0, outflow: 0 };
        if (dir === "in") n.inflow += f.value;
        else n.outflow += f.value;
        nodeMap.set(p.key, n);
      }
    }
    const netMax = Math.max(1, ...[...nodeMap.values()].map((n) => Math.abs(n.inflow - n.outflow)));
    const netColors = schemeColors(o.netScheme ?? "teal-coral", 5, c.light ? "light" : "dark");
    ctx.save();
    ctx.lineCap = "round";
    const hot = c.highlight;
    for (const f of [...this.flows].reverse()) {
      const isHot = hot === f.key;
      const dim = hot && !isHot && !hot.startsWith("node:") ? 0.35 : hot?.startsWith("node:") && !(`node:${f.from.key}` === hot || `node:${f.to.key}` === hot) ? 0.25 : 1;
      const end = f.pts[f.pts.length - 1];
      const cum = cumulative(f.pts);
      const cut = cum[cum.length - 1] - f.width * 1.6 - 4;
      const tail = along(f.pts, cum, cut);
      const line = f.pts.filter((_, i) => cum[i] < cut);
      line.push(tail.p);
      ctx.lineWidth = f.width + 2;
      ctx.strokeStyle = alpha(base.halo, 0.6 * dim);
      strokePolyline(ctx, line);
      if (migration) {
        const g = ctx.createLinearGradient(f.pts[0].x, f.pts[0].y, end.x, end.y);
        g.addColorStop(0, alpha(color, 0.12 * dim));
        g.addColorStop(1, alpha(color, (isHot ? 1 : 0.9) * dim));
        ctx.strokeStyle = g;
      } else ctx.strokeStyle = alpha(color, (isHot ? 0.95 : 0.7) * dim);
      ctx.lineWidth = f.width;
      strokePolyline(ctx, line);
      arrowHead(ctx, end, tail.tangent, f.width * 1.6 + 5, alpha(isHot ? base.accent : color, (migration ? 0.95 : 0.85) * dim));
    }
    this.nodes = [];
    for (const n of nodeMap.values()) {
      const p = project(n.lat, n.lng);
      if (p.x < -20 || p.y < -20 || p.x > width + 20 || p.y > height + 20) continue;
      const net = n.inflow - n.outflow;
      const r = migration ? 3 + Math.sqrt(Math.abs(net) / netMax) * 9 : 3.2;
      const fill = migration ? netColors[net > 0 ? (net / netMax > 0.4 ? 4 : 3) : net < 0 ? (-net / netMax > 0.4 ? 0 : 1) : 2] : base.ink;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 1.5, 0, Math.PI * 2);
      ctx.fillStyle = base.halo;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      if (hot === `node:${n.key}`) {
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = base.accent;
        ctx.stroke();
      }
      this.nodes.push({ key: n.key, name: n.name, x: p.x, y: p.y, r, net, inflow: n.inflow, outflow: n.outflow });
    }
    if (o.labels !== false) {
      ctx.font = fontAt(base.font, 500, 11);
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const ranked = [...this.nodes].sort((a, b) => b.inflow + b.outflow - (a.inflow + a.outflow)).slice(0, 8);
      for (const n of ranked) {
        const box = { x: n.x + n.r + 3, y: n.y - 7, w: ctx.measureText(n.name).width + 2, h: 14 };
        if (c.reserved.some((b) => box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y)) continue;
        ctx.lineWidth = 3;
        ctx.strokeStyle = base.halo;
        ctx.strokeText(n.name, box.x, n.y);
        ctx.fillStyle = base.inkMuted;
        ctx.fillText(n.name, box.x, n.y);
        c.reserved.push(box);
      }
    }
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    const o = this.options;
    const zh = this.lang === "zh";
    const fmt = (v: number) => formatValue(v, { lang: this.lang, unit: o.unit, compact: false });
    for (const n of this.nodes) {
      if (Math.hypot(n.x - p.x, n.y - p.y) > n.r + 4) continue;
      return {
        layerId: this.id,
        key: `node:${n.key}`,
        title: n.name,
        rows: [
          [zh ? "流入" : "In", fmt(n.inflow)],
          [zh ? "流出" : "Out", fmt(n.outflow)],
          [zh ? "净流量" : "Net", `${n.net > 0 ? "+" : ""}${fmt(n.net)}`],
        ],
      };
    }
    let best: Flow | null = null;
    let bd = Infinity;
    for (const f of this.flows) {
      const d = distanceToPolyline(p, f.pts) - f.width / 2;
      if (d < bd) [best, bd] = [f, d];
    }
    if (!best || bd > 5) return null;
    const back = this.flows.find((f) => f.from.key === best!.to.key && f.to.key === best!.from.key);
    const rows: [string, string][] = [[o.title ?? (zh ? "流量" : "Flow"), fmt(best.value)]];
    if (back) rows.push([zh ? "反向" : "Reverse", fmt(back.value)]);
    return { layerId: this.id, key: best.key, title: `${best.from.name} → ${best.to.name}`, rows, color: this.baseColor(false), datum: best };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec[] {
    const o = this.options;
    const light = theme.kind === "light";
    const zh = lang === "zh";
    const color = this.baseColor(light);
    const max = this.flows[0]?.value ?? this.pairs(lang)[0]?.value ?? 0;
    const note = this.rest.count > 0 ? (zh ? `只画前 ${o.top ?? 20} 条；其余 ${this.rest.count} 条合计 ${formatValue(this.rest.value, { lang, unit: o.unit })}` : `Top ${o.top ?? 20} drawn; ${this.rest.count} more total ${formatValue(this.rest.value, { lang, unit: o.unit })}`) : zh ? "线宽按 √ 缩放" : "Width on a sqrt scale";
    const out: LegendSpec[] = [
      {
        kind: "categorical",
        title: o.title ?? (zh ? "流量" : "Flow"),
        items: [
          { label: `${zh ? "最大 " : "Max "}${formatValue(max, { lang, unit: o.unit })}`, color, shape: "line" },
          { label: (o.mode ?? "both") === "net" ? (zh ? "净流向（箭头）" : "Net direction (arrow)") : zh ? "双向并排（箭头为方向）" : "Both directions side by side", color: alpha(color, 0.6), shape: "line" },
        ],
        note,
      },
    ];
    if (o.style === "migration") {
      const nc = schemeColors(o.netScheme ?? "teal-coral", 5, light ? "light" : "dark");
      out.push({ kind: "categorical", title: zh ? "净迁移" : "Net migration", items: [{ label: zh ? "净流入" : "Net inflow", color: nc[4] }, { label: zh ? "持平" : "Balanced", color: nc[2] }, { label: zh ? "净流出" : "Net outflow", color: nc[0] }], note: zh ? "圆大小 = 净流量；线由浅到深指向目的地" : "Circle size = net; lines fade in toward the destination" });
    }
    return out;
  }
}

/**
 * 迁移图 Migration: OD flows styled for movement of people — gradient arrows
 * (faint at the origin, strong at the destination) and endpoints coloured
 * by net inflow (warm) or outflow (cool). Filter with `year` to play years.
 */
export class MigrationLayer extends OdFlowsLayer {
  override readonly type = "migration";
  constructor(options: Omit<OdFlowsOptions, "style">) {
    super({ ...options, style: "migration" }, "migration");
  }
}
