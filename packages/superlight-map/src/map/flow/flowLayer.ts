import L from "leaflet";
import type { Canvas2D } from "./types";

export type FlowPainter = (ctx: Canvas2D, width: number, height: number) => void;
/** Paints one animation frame; `time` in seconds. */
export type MotionPainter = (ctx: Canvas2D, width: number, height: number, time: number) => void;

/** Frame cap for the pulse animation: ~60 fps, so 120/144 Hz screens do not double the work. */
const MIN_FRAME_MS = 15;

/**
 * HiDPI canvases in their own Leaflet pane, drawn in container pixels. The
 * static canvas (links, markers, labels) is redrawn on move, zoom, resize
 * and hover. The motion canvas on top exists only while a motion painter is
 * set (the animated line style without reduced motion): a throttled
 * requestAnimationFrame loop that pauses while the tab is hidden.
 * `dataset.frames` / `dataset.paintMs` on the canvases expose paint cost.
 */
export class FlowCanvasLayer {
  readonly canvas: HTMLCanvasElement;
  private motionCanvas: HTMLCanvasElement | null = null;
  private motion: MotionPainter | null = null;
  private frame = 0;
  private loop = 0;
  private last = 0;
  private readonly started = typeof performance !== "undefined" ? performance.now() : 0;
  private readonly pane: HTMLElement;
  private readonly redraw = () => this.schedule();
  private readonly onVisibility = () => this.startLoop();

  constructor(
    private readonly map: L.Map,
    private readonly paint: FlowPainter,
  ) {
    const paneName = "slm-flow";
    this.pane = map.getPane(paneName) ?? map.createPane(paneName);
    this.pane.style.zIndex = "450";
    this.pane.style.pointerEvents = "none";
    this.canvas = L.DomUtil.create("canvas", "slm-flow leaflet-zoom-hide", this.pane) as HTMLCanvasElement;
    this.canvas.dataset.frames = "0";
    this.canvas.dataset.paintMs = "0";
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", this.onVisibility);
    map.on("move zoomend resize viewreset", this.redraw);
    this.draw();
  }

  /** Turn the motion canvas on (painter) or off (null). */
  setMotion(motion: MotionPainter | null): void {
    this.motion = motion;
    if (!motion) {
      if (this.loop && typeof cancelAnimationFrame === "function") cancelAnimationFrame(this.loop);
      this.loop = 0;
      this.motionCanvas?.remove();
      this.motionCanvas = null;
      return;
    }
    if (!this.motionCanvas) {
      this.motionCanvas = L.DomUtil.create("canvas", "slm-flow slm-flow--motion leaflet-zoom-hide", this.pane) as HTMLCanvasElement;
      this.motionCanvas.dataset.frames = "0";
      this.motionCanvas.dataset.paintMs = "0";
    }
    this.startLoop();
  }

  get hasMotion(): boolean {
    return this.motionCanvas !== null;
  }

  schedule(): void {
    if (typeof requestAnimationFrame !== "function") {
      this.draw();
      return;
    }
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
    });
  }

  /** Size and position a canvas over the viewport; returns its context, cleared and scaled. */
  private prepare(canvas: HTMLCanvasElement): { ctx: Canvas2D; width: number; height: number } | null {
    const size = this.map.getSize();
    const ratio = typeof window !== "undefined" && window.devicePixelRatio ? window.devicePixelRatio : 1;
    const w = Math.max(1, Math.round(size.x * ratio));
    const h = Math.max(1, Math.round(size.y * ratio));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = `${size.x}px`;
      canvas.style.height = `${size.y}px`;
    }
    L.DomUtil.setPosition(canvas, this.map.containerPointToLayerPoint([0, 0]));
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null; // jsdom without a canvas backend
    }
    if (!ctx) return null;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, size.x, size.y);
    return { ctx: ctx as unknown as Canvas2D, width: size.x, height: size.y };
  }

  draw(): void {
    const target = this.prepare(this.canvas);
    if (!target) return;
    const t0 = typeof performance !== "undefined" ? performance.now() : 0;
    this.paint(target.ctx, target.width, target.height);
    const data = this.canvas.dataset;
    data.frames = String(Number(data.frames) + 1);
    data.paintMs = String(Number(data.paintMs) + ((typeof performance !== "undefined" ? performance.now() : 0) - t0));
  }

  private startLoop(): void {
    if (!this.motion || !this.motionCanvas || this.loop || typeof requestAnimationFrame !== "function") return;
    if (typeof document !== "undefined" && document.hidden) return;
    const tick = (now: number) => {
      this.loop = 0;
      if (!this.motion || !this.motionCanvas) return;
      if (typeof document !== "undefined" && document.hidden) return; // resumes on visibilitychange
      if (now - this.last >= MIN_FRAME_MS) {
        this.last = now;
        const target = this.prepare(this.motionCanvas);
        if (target) {
          const t0 = performance.now();
          this.motion(target.ctx, target.width, target.height, (now - this.started) / 1000);
          const data = this.motionCanvas.dataset;
          data.frames = String(Number(data.frames) + 1);
          data.paintMs = String(Number(data.paintMs) + (performance.now() - t0));
        }
      }
      this.loop = requestAnimationFrame(tick);
    };
    this.loop = requestAnimationFrame(tick);
  }

  remove(): void {
    if (typeof cancelAnimationFrame === "function") {
      if (this.frame) cancelAnimationFrame(this.frame);
      if (this.loop) cancelAnimationFrame(this.loop);
    }
    this.loop = 0;
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", this.onVisibility);
    this.map.off("move zoomend resize viewreset", this.redraw);
    this.canvas.remove();
    this.motionCanvas?.remove();
  }
}
