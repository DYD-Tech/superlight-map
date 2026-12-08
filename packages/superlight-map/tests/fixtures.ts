import { createCanvas } from "@napi-rs/canvas";
import type { Canvas2D, FlowEdge, FlowNetwork, FlowNode, Projector } from "../src/index";

const node = (id: string, lat: number, lng: number, role: FlowNode["role"] = "collaborator"): FlowNode => ({ id, name: id.toUpperCase(), lat, lng, weight: 1, role });

/** A small ScholarNet-like network: home, collaborators, cited-only institutions and two cross links. */
export function sampleNetwork(): FlowNetwork {
  const nodes = [
    node("oxford", 51.75, -1.25, "home"),
    node("cambridge", 52.2, 0.12),
    node("eth", 47.38, 8.55),
    node("mit", 42.36, -71.09),
    node("stanford", 37.43, -122.17),
    node("toronto", 43.66, -79.4),
    node("tsinghua", 40.0, 116.33),
    node("tokyo", 35.71, 139.76),
    node("nus", 1.3, 103.78),
    node("sydney", -33.89, 151.19, "citation"),
    node("usp", -23.56, -46.73, "citation"),
    node("capetown", -33.96, 18.46, "citation"),
    node("caltech", 34.14, -118.13, "citation"),
  ];
  const c = (from: string, to: string, weight: number): FlowEdge => ({ from, to, weight, kind: "collaboration" });
  const t = (from: string, to: string, weight: number): FlowEdge => ({ from, to, weight, kind: "citation" });
  const edges = [
    c("oxford", "cambridge", 12), c("oxford", "eth", 9), c("oxford", "mit", 11), c("oxford", "stanford", 8),
    c("oxford", "toronto", 6), c("oxford", "tsinghua", 5), c("oxford", "tokyo", 4), c("oxford", "nus", 3),
    c("mit", "stanford", 4), c("tokyo", "tsinghua", 2),
    t("sydney", "oxford", 5), t("usp", "oxford", 3), t("capetown", "oxford", 2), t("caltech", "oxford", 4), t("caltech", "mit", 2),
  ];
  for (const n of nodes) n.weight = edges.filter((e) => e.from === n.id || e.to === n.id).reduce((s, e) => s + e.weight, 0);
  return { nodes, edges };
}

export const WIDTH = 640;
export const HEIGHT = 380;

/** Equirectangular projector filling the test canvas. */
export const project: Projector = (lat, lng) => ({ x: ((lng + 180) / 360) * WIDTH, y: ((90 - lat) / 180) * HEIGHT });

export function makeCanvas(background: string) {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  return { canvas, ctx: ctx as unknown as Canvas2D, pixels: () => ctx.getImageData(0, 0, WIDTH, HEIGHT).data };
}

/** Share of pixels that differ from the background colour. */
export function inkShare(data: Uint8ClampedArray, background: [number, number, number]): number {
  let ink = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (Math.abs(data[i] - background[0]) + Math.abs(data[i + 1] - background[1]) + Math.abs(data[i + 2] - background[2]) > 24) ink++;
  }
  return ink / (data.length / 4);
}

/** Mean absolute per-channel difference between two images, 0..255. */
export function imageDistance(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 4) sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
  return sum / ((a.length / 4) * 3);
}
