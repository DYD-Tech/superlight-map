import { alpha } from "../core/color";
import type { Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { categoricalColors, DEFAULT_CATEGORICAL } from "../core/schemes";
import { geodesicKm } from "../map/flow/geometry";
import type { Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";
import { geoLine, strokePolyline, unwrap } from "./routeShared";
import { fontAt } from "./shared";

export interface ItineraryStop {
  lat: number;
  lng: number;
  label: string;
  /** Time label, e.g. "2024-03" or "Day 2". */
  t?: string;
  id?: string;
}

export interface ItineraryOptions {
  id?: string;
  data: ItineraryStop[];
  /** Highlight stops up to this index (0-based), e.g. driven by a timeline; later legs are dimmed. Default: all. */
  active?: number | null;
  color?: string;
  scheme?: string;
  /** Show time labels under stop names. Default true. */
  times?: boolean;
  /** Dashed connectors. Default false. */
  dashed?: boolean;
  title?: string;
}

/**
 * 行程序列 Itinerary: numbered stops joined in order along great circles,
 * with time labels; the first and last stops are emphasised. `active` dims
 * what comes later, for linking with a timeline.
 */
export class ItineraryLayer extends BaseLayer<ItineraryOptions> {
  readonly type = "itinerary";
  private drawn: { s: ItineraryStop; i: number; x: number; y: number; r: number }[] = [];
  private lang: Lang = "zh";

  constructor(options: ItineraryOptions) {
    super(options, "itinerary");
  }

  private color(light: boolean): string {
    return this.options.color ?? categoricalColors(this.options.scheme ?? DEFAULT_CATEGORICAL, 1, light ? "light" : "dark")[0];
  }

  draw(c: LayerContext): void {
    const { ctx, project, base, width, height } = c;
    this.lang = c.lang;
    const o = this.options;
    const stops = o.data.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng));
    const coords = unwrap(stops.map((s) => [s.lat, s.lng] as [number, number]));
    const active = o.active ?? stops.length - 1;
    const color = this.color(c.light);
    ctx.save();
    ctx.lineCap = "round";
    // Legs.
    for (let i = 1; i < coords.length; i++) {
      const pts = geoLine([coords[i - 1], coords[i]], project, 24);
      const on = i <= active;
      ctx.setLineDash(o.dashed ? [5, 5] : []);
      ctx.lineWidth = 4;
      ctx.strokeStyle = alpha(base.halo, 0.6);
      strokePolyline(ctx, pts);
      ctx.lineWidth = 2;
      ctx.strokeStyle = alpha(color, on ? 0.9 : 0.25);
      strokePolyline(ctx, pts);
    }
    ctx.setLineDash([]);
    // Stops: numbered circles; start and end bigger with a ring.
    this.drawn = [];
    const n = coords.length;
    coords.forEach(([lat, lng], i) => {
      const p = project(lat, lng);
      const edge = i === 0 || i === n - 1;
      const r = edge ? 10 : 8;
      const on = i <= active;
      const hot = c.highlight === String(i);
      if (edge) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = alpha(color, on ? 0.8 : 0.3);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 1.5, 0, Math.PI * 2);
      ctx.fillStyle = base.halo;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = on ? color : alpha(color, 0.35);
      ctx.fill();
      if (hot || i === active) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = base.accent;
        ctx.stroke();
      }
      ctx.font = fontAt(base.font, 700, edge ? 11 : 10);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = c.light ? "#ffffff" : "#04121c";
      ctx.fillText(String(i + 1), p.x, p.y + 0.5);
      this.drawn.push({ s: stops[i], i, x: p.x, y: p.y, r });
    });
    // Labels: name and time, placed right (or left near the edge), avoiding each other.
    for (const m of this.drawn) {
      const name = m.s.label;
      const time = o.times !== false ? m.s.t : undefined;
      ctx.font = fontAt(base.font, 600, 11.5);
      const w = Math.max(ctx.measureText(name).width, time ? ctx.measureText(time).width * 0.95 : 0);
      const h = time ? 28 : 14;
      const cands = [
        { x: m.x + m.r + 6, y: m.y - h / 2, align: "left" as const },
        { x: m.x - m.r - 6 - w, y: m.y - h / 2, align: "left" as const },
        { x: m.x - w / 2, y: m.y - m.r - 6 - h, align: "left" as const },
        { x: m.x - w / 2, y: m.y + m.r + 6, align: "left" as const },
      ];
      const pick =
        cands.find((b) => b.x >= 2 && b.x + w <= width - 2 && b.y >= 2 && b.y + h <= height - 2 && !c.reserved.some((r) => b.x < r.x + r.w && b.x + w > r.x && b.y < r.y + r.h && b.y + h > r.y) && !this.drawn.some((d) => d !== m && Math.hypot(d.x - Math.max(b.x, Math.min(d.x, b.x + w)), d.y - Math.max(b.y, Math.min(d.y, b.y + h))) < d.r + 2)) ?? cands[0];
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const text = (s: string, y: number, font: string, fill: string) => {
        ctx.font = font;
        ctx.lineWidth = 3;
        ctx.strokeStyle = base.halo;
        ctx.strokeText(s, pick.x, y);
        ctx.fillStyle = fill;
        ctx.fillText(s, pick.x, y);
      };
      const on = m.i <= active;
      text(name, pick.y, fontAt(base.font, 600, 11.5), on ? base.ink : base.inkMuted);
      if (time) text(time, pick.y + 14, fontAt(base.font, 400, 10.5), base.inkMuted);
      c.reserved.push({ x: pick.x, y: pick.y, w, h });
    }
    ctx.restore();
  }

  hitTest(p: Point): HitResult | null {
    const zh = this.lang === "zh";
    for (const m of this.drawn) {
      if (Math.hypot(m.x - p.x, m.y - p.y) > m.r + 3) continue;
      const rows: [string, string][] = [[zh ? "第几站" : "Stop", `${m.i + 1} / ${this.drawn.length}`]];
      if (m.s.t) rows.push([zh ? "时间" : "Time", m.s.t]);
      const prev = this.drawn[m.i - 1];
      if (prev) rows.push([zh ? "距上一站" : "From previous", `${Math.round(geodesicKm(prev.s.lat, prev.s.lng, m.s.lat, m.s.lng)).toLocaleString()} km`]);
      return { layerId: this.id, key: String(m.i), title: m.s.label, rows, color: this.color(false), datum: m.s };
    }
    return null;
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec {
    const zh = lang === "zh";
    const color = this.color(theme.kind === "light");
    return { kind: "categorical", title: this.options.title ?? (zh ? "行程" : "Itinerary"), items: [{ label: zh ? "站点（按顺序编号）" : "Stops (numbered in order)", color }, { label: zh ? "行程段" : "Legs", color, shape: "line" }], note: zh ? "外圈 = 起点和终点" : "Ring = start and end" };
  }
}
