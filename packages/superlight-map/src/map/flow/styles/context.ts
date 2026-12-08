import type { MarkerKind, Rect } from "../prepare";
import type { Canvas2D, FlowFocus, FlowNode, FlowPath, FlowTheme, Link, Projector } from "../types";
import { fanBends, quadPoints, sideControl } from "../geometry";
import type { Point } from "../types";

/** Everything a line style needs to draw one frame. */
export interface StyleContext {
  ctx: Canvas2D;
  flow: FlowTheme;
  /** Links to draw, citations first then weak to strong; styles may reorder. */
  links: Link[];
  nodes: Map<string, FlowNode>;
  project: Projector;
  /** Clearance radius of an institution marker in px (lines stop short of it; includes the home rings). */
  radius(id: string): number;
  zoom: number;
  focus: FlowFocus | null;
  width: number;
  height: number;
}

export interface StyleOutput {
  paths: FlowPath[];
  /** Screen boxes the style wrote text into, kept clear of institution labels. */
  reserved?: Rect[];
}

/** Ids of the built-in line styles. */
export type LineStyleId = "pulse" | "cartographic" | "needle" | "bundle" | "circuit" | "survey" | "tube";

export interface LineStyleDef {
  id: LineStyleId;
  /** Chinese name shown in pickers. */
  label: string;
  title: string;
  /** One-line description (Chinese). */
  description: string;
  /** True when the style has a motion layer (travelling pulses). */
  animated: boolean;
  markers: MarkerKind;
  draw(c: StyleContext): StyleOutput;
}

/**
 * Fanned quadratic arcs hub -> far end. `group` decides which links fan
 * together (one hub, or one hub and link kind).
 */
export function fannedArcs(links: Link[], group: (l: Link) => string, base: number, spread: number, segments = 40): Point[][] {
  const bends = fanBends(
    links.map((l) => ({ hub: group(l), a: l.a, b: l.b, weight: l.edge.weight })),
    base,
    spread,
  );
  return links.map((link, i) => quadPoints(link.a, sideControl(link.a, link.b, bends[i]), link.b, segments));
}

/** The points ordered edge source -> target (fans are built hub -> far end). */
export const sourceToTarget = (link: Link, pts: Point[]): Point[] => (link.forward ? pts : [...pts].reverse());

/** Focused links last; with `wideFirst`, wider first so narrow flows sit on top (Jenny et al. 2018 §4.1). */
export function paintOrder<T extends { link: Link; w: number }>(items: T[], wideFirst: boolean): T[] {
  const sorted = [...items].sort((x, y) => (wideFirst ? y.w - x.w : x.w - y.w));
  return [...sorted.filter((g) => g.link.state !== 2), ...sorted.filter((g) => g.link.state === 2)];
}
