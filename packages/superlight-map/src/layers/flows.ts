import { t, type Lang } from "../core/format";
import { BaseLayer, type HitResult, type LayerContext } from "../core/layer";
import type { LegendSpec } from "../core/legend";
import { applyPalette, paletteById } from "../map/flow/palettes";
import { lineStyleById, type LineStyleId } from "../map/flow/lineStyles";
import { drawFlowMotion } from "../map/flow/motion";
import { edgeKey } from "../map/flow/prepare";
import { drawFlowNetwork, hitTestFlow, hitTestNode } from "../map/flow/render";
import type { FlowFocus, FlowNetwork, FlowScene, FlowTheme, NetworkLayer, Point } from "../map/flow/types";
import type { MapTheme } from "../map/themes";

export interface FlowsOptions {
  id?: string;
  /** Institutions (nodes with lat, lng, weight, role) and weighted links. */
  network: FlowNetwork;
  /** How links are drawn. Default "pulse" (animated unless motion is reduced). */
  lineStyle?: LineStyleId | string;
  /** Link palette id. Default "mint-sky". */
  palette?: string;
  /** Which links. Default "both". */
  layer?: NetworkLayer;
  /** Institution labels. Default true. */
  labels?: boolean;
  /** Focus one institution or link (hover sets it on live maps). */
  focus?: FlowFocus | null;
}

/** 机构流向图 Flow map: the institution network of ScholarNet, in seven line styles. */
export class FlowsLayer extends BaseLayer<FlowsOptions> {
  readonly type = "flows";
  /** What was painted last: link centre lines and markers in container px. */
  scene: FlowScene | null = null;
  private lang: Lang = "zh";

  constructor(options: FlowsOptions) {
    super(options, "flows");
  }

  flowTheme(theme: MapTheme): FlowTheme {
    return applyPalette(theme.flow, paletteById(this.options.palette).id);
  }

  private focusFor(c: LayerContext): FlowFocus | null {
    if (this.options.focus) return this.options.focus;
    if (!c.highlight) return null;
    return c.highlight.startsWith("node:") ? { nodeId: c.highlight.slice(5) } : { edgeKey: c.highlight.slice(5) };
  }

  draw(c: LayerContext): void {
    this.lang = c.lang;
    const flow = this.flowTheme(c.theme);
    const o = this.options;
    this.scene = drawFlowNetwork(c.ctx, {
      width: c.width,
      height: c.height,
      project: c.project,
      flow,
      network: o.network,
      layer: o.layer ?? "both",
      lineStyle: o.lineStyle,
      zoom: c.zoom,
      focus: this.focusFor(c),
      labels: o.labels !== false,
    });
    if (lineStyleById(o.lineStyle).animated && (c.reducedMotion || c.engine === "still")) {
      drawFlowMotion(c.ctx, this.scene, { flow, time: 0, frozen: true });
    }
  }

  isAnimated(reducedMotion: boolean): boolean {
    return lineStyleById(this.options.lineStyle).animated && !reducedMotion;
  }

  drawMotion(c: LayerContext, time: number): void {
    if (this.scene) drawFlowMotion(c.ctx, this.scene, { flow: this.flowTheme(c.theme), time });
  }

  hitTest(p: Point): HitResult | null {
    const node = hitTestNode(this.scene, p);
    const lang = this.lang;
    if (node) {
      return {
        layerId: this.id,
        key: `node:${node.node.id}`,
        title: node.node.name,
        rows: [[t(lang, "institution"), `${node.node.weight}${t(lang, "papers")}`]],
        datum: node.node,
      };
    }
    const hit = hitTestFlow(this.scene, p);
    if (!hit) return null;
    const names = new Map(this.options.network.nodes.map((n) => [n.id, n.name]));
    return {
      layerId: this.id,
      key: `edge:${hit.key}`,
      title: `${names.get(hit.edge.from) ?? hit.edge.from} → ${names.get(hit.edge.to) ?? hit.edge.to}`,
      rows: [[t(lang, hit.edge.kind), `${hit.edge.weight}${t(lang, "papers")}`]],
      datum: hit.edge,
    };
  }

  legend(theme: MapTheme, lang: Lang): LegendSpec | null {
    const flow = this.flowTheme(theme);
    const layer = this.options.layer ?? "both";
    const items: { label: string; color: string; shape: "line" | "circle" }[] = [];
    if (layer !== "citation") items.push({ label: t(lang, "collaboration"), color: flow.roles.collaborator, shape: "line" });
    if (layer !== "collaboration") items.push({ label: t(lang, "citation"), color: flow.roles.citation, shape: "line" });
    return { kind: "categorical", title: t(lang, "links"), items, note: lang === "zh" ? "线宽表示论文数" : "Width shows papers" };
  }
}

export { edgeKey };
