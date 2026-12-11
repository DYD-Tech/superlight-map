import type { Canvas2D, Point, Projector } from "../map/flow/types";
import type { MapTheme, ThemeBase } from "../map/themes";
import type { Lang } from "./format";
import type { LegendSpec } from "./legend";
import type { EngineId } from "./stage";

/** Everything a layer needs to paint one frame. */
export interface LayerContext {
  ctx: Canvas2D;
  width: number;
  height: number;
  project: Projector;
  zoom: number;
  theme: MapTheme;
  base: ThemeBase;
  /** True on light (paper) themes. */
  light: boolean;
  engine: EngineId;
  lang: Lang;
  reducedMotion: boolean;
  /** Key of the hovered item of this layer (see {@link HitResult.key}), or null. */
  highlight: string | null;
  /** Label boxes already taken this frame (layers append theirs), for collision avoidance across layers. */
  reserved: Box[];
  /** On the projected engine: the projection, for layers that need more than `project` (e.g. lifted globe arcs). */
  projection?: {
    id: string;
    rotate: [number, number];
    scale: number;
    cx: number;
    cy: number;
    /** Flat projections: the central meridian (degrees). Area layers cut their rings at its seam (cutFeatures, seamOf). */
    centralMeridian?: number;
  };
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What is under the pointer: shown in the tooltip. */
export interface HitResult {
  layerId: string;
  /** Stable key of the item (used for highlight). */
  key: string;
  title: string;
  subtitle?: string;
  rows?: [label: string, value: string][];
  /** Colour chip next to the title. */
  color?: string;
  /** The datum, for host callbacks. */
  datum?: unknown;
}

/**
 * A pluggable layer. Hosts (the Leaflet engine, renderStill, PNG export) call
 * `draw` with a {@link LayerContext}; interactive hosts call `hitTest` on hover
 * and `drawMotion` every frame when `isAnimated` is true.
 */
export interface Layer<O = unknown> {
  readonly id: string;
  /** Chart type id, e.g. "choropleth". */
  readonly type: string;
  draw(c: LayerContext): void;
  /** Hit test in container px against what was last drawn. */
  hitTest?(p: Point): HitResult | null;
  /** One legend block, several (e.g. size and category), or none. */
  legend?(theme: MapTheme, lang: Lang): LegendSpec | LegendSpec[] | null;
  isAnimated?(reducedMotion: boolean): boolean;
  drawMotion?(c: LayerContext, time: number): void;
  getOptions(): O;
  setOptions(options: Partial<O>): void;
  /** Called by interactive hosts when a legend cell with this layer's id is hovered (key) or left (null). */
  legendHover?(key: string | null): void;
  /** Set by the host: call to request a redraw. */
  invalidate?: () => void;
}

let seq = 0;

/** Base class: options storage, ids and redraw requests. */
export abstract class BaseLayer<O extends object> implements Layer<O> {
  readonly id: string;
  abstract readonly type: string;
  protected options: O;
  invalidate?: () => void;

  constructor(options: O & { id?: string }, prefix: string) {
    this.id = options.id ?? `${prefix}-${++seq}`;
    this.options = { ...options };
  }

  getOptions(): O {
    return this.options;
  }

  setOptions(options: Partial<O>): void {
    this.options = { ...this.options, ...options };
    this.changed();
  }

  protected changed(): void {
    this.invalidate?.();
  }

  abstract draw(c: LayerContext): void;
}
