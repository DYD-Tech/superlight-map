/** Data and drawing types for the flow layer (institution networks). DOM-free. */

/** `home` is the focal institution; `collaborator` shares papers with it; `citation` is only cited. */
export type InstitutionRole = "home" | "collaborator" | "citation";
export type LinkKind = "collaboration" | "citation";
/** Which links to draw. */
export type NetworkLayer = "both" | "collaboration" | "citation";

export interface FlowNode {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** Size of the institution (e.g. linked papers); markers are sqrt-scaled. */
  weight: number;
  role: InstitutionRole;
}

export interface FlowEdge {
  from: string;
  to: string;
  kind: LinkKind;
  /** Quantity on the link (e.g. shared papers); widths are sqrt-scaled. */
  weight: number;
  /** Optional examples shown in the link popup. */
  titles?: string[];
}

/** A weighted institution network, e.g. one ScholarNet author. */
export interface FlowNetwork {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export interface Point {
  x: number;
  y: number;
}

/** Latitude / longitude to canvas pixels. */
export type Projector = (lat: number, lng: number) => Point;

/**
 * Minimal 2D context surface used by the painters, so browser canvases and
 * Node canvases (@napi-rs/canvas in tests) both fit.
 */
export type Canvas2D = Pick<
  CanvasRenderingContext2D,
  | "save"
  | "restore"
  | "beginPath"
  | "closePath"
  | "moveTo"
  | "lineTo"
  | "quadraticCurveTo"
  | "bezierCurveTo"
  | "arc"
  | "arcTo"
  | "rect"
  | "fill"
  | "stroke"
  | "fillRect"
  | "fillText"
  | "strokeText"
  | "measureText"
  | "setLineDash"
  | "createLinearGradient"
  | "createRadialGradient"
  | "setTransform"
  | "clearRect"
  | "translate"
  | "rotate"
  | "clip"
> & {
  globalAlpha: number;
  globalCompositeOperation: string;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  fillStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  lineDashOffset: number;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
};

/**
 * Drawing tokens a theme gives the flow layer. Link colours come from the
 * palette (palettes.ts), which overrides `roles.collaborator`, `roles.citation`,
 * `sourceTint` and `core`.
 */
export interface FlowTheme {
  /** Marker colours by role. */
  roles: Record<InstitutionRole, string>;
  /** Sea colour, used for casings and marker outlines so lines and dots separate cleanly. */
  sea: string;
  /** Link width in CSS px for the weakest and strongest link (sqrt-scaled between). */
  arcWidth: [number, number];
  /** Link alpha for the weakest and strongest link. */
  arcAlpha: [number, number];
  /** Bow of curved links as a share of the chord length. */
  curvature: number;
  /** Additive bloom of the luminous (animated) style; null for none. */
  glow: { widthPx: number; alpha: number } | null;
  /** White-hot core of strong luminous links and pulse heads. */
  core: string;
  /** Hub-end tint of luminous gradients. */
  sourceTint: string;
  /** Light pulses of the animated style: seconds per trip (weakest, strongest), trail px, head px. */
  pulse: { period: [number, number]; trail: number; head: number };
  /** Citations are secondary: width and alpha multiplier (collaboration = 1). */
  citationEmphasis: number;
  marker: {
    radius: [number, number];
    haloScale: number;
    haloAlpha: number;
    homeRing: string;
  };
  labels: { max: number; font: string; color: string; strong: string; halo: string };
  /** Fainter links as the network grows: alpha × clamp(sqrt(ref / edges), min, 1). */
  density: { ref: number; min: number };
  /**
   * Light (paper) theme: no additive blending, and palettes are re-toned
   * darker by applyPalette so neon link colours stay readable on white.
   */
  light?: boolean;
}

/** Hover focus: one institution (all its links) or one link. */
export interface FlowFocus {
  nodeId?: string;
  edgeKey?: string;
}

/** A link ready to draw, in canvas pixels. */
export interface Link {
  edge: FlowEdge;
  key: string;
  /** Busy end (hub) first: links fan out of it and direction cues point away from it. */
  hubId: string;
  otherId: string;
  a: Point;
  b: Point;
  /** Edge source and target in canvas pixels (direction of the data, not of the fan). */
  from: Point;
  to: Point;
  /** True when the hub is the edge source. */
  forward: boolean;
  /** sqrt weight share in [0, 1]. */
  share: number;
  width: number;
  alpha: number;
  color: string;
  fromColor: string;
  hubHome: boolean;
  /** Density and pass-through fade, already folded into `alpha`. */
  fade: number;
  /** 1 = normal, 0 = dimmed by focus, 2 = focused. */
  state: 0 | 1 | 2;
}

/** One painted link: its centre line from hub to far end, for hit testing and motion. */
export interface FlowPath {
  edge: FlowEdge;
  key: string;
  pts: Point[];
  /** Cumulative length along `pts`. */
  cum: number[];
  color: string;
  share: number;
  width: number;
  fade: number;
  state: 0 | 1 | 2;
}

export interface PlacedNode {
  node: FlowNode;
  x: number;
  y: number;
  r: number;
}

/** What was painted: link centre lines and markers, for hit testing and the motion layer. */
export interface FlowScene {
  paths: FlowPath[];
  nodes: PlacedNode[];
}
