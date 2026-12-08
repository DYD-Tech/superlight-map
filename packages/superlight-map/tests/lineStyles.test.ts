import { describe, expect, it } from "vitest";
import {
  DEFAULT_LINE_STYLE,
  LINE_STYLES,
  THEMES,
  applyPalette,
  drawFlowMotion,
  drawFlowNetwork,
  hitTestFlow,
  hitTestNode,
  lineStyleById,
} from "../src/index";
import { HEIGHT, WIDTH, imageDistance, inkShare, makeCanvas, project, sampleNetwork } from "./fixtures";

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

function render(styleId: string, themeId: string, options: { focus?: { nodeId?: string; edgeKey?: string } } = {}) {
  const theme = THEMES.find((t) => t.id === themeId)!;
  const { ctx, pixels } = makeCanvas(theme.basemap.sea);
  const scene = drawFlowNetwork(ctx, {
    width: WIDTH,
    height: HEIGHT,
    project,
    flow: applyPalette(theme.flow, "mint-sky"),
    network: sampleNetwork(),
    lineStyle: styleId,
    focus: options.focus,
    labels: false,
  });
  return { scene, data: pixels(), sea: rgb(theme.basemap.sea), theme };
}

describe("line style registry", () => {
  it("has one animated style and at least five static ones, uniquely named", () => {
    expect(LINE_STYLES.filter((s) => s.animated).map((s) => s.id)).toEqual(["pulse"]);
    expect(LINE_STYLES.filter((s) => !s.animated).length).toBeGreaterThanOrEqual(5);
    expect(new Set(LINE_STYLES.map((s) => s.id)).size).toBe(LINE_STYLES.length);
    expect(new Set(LINE_STYLES.map((s) => s.label)).size).toBe(LINE_STYLES.length);
    for (const s of LINE_STYLES) {
      expect(s.label).toMatch(/[\u4e00-\u9fff]/);
      expect(s.description.length).toBeGreaterThan(10);
    }
    expect(lineStyleById("nope").id).toBe(DEFAULT_LINE_STYLE);
    expect(lineStyleById("circuit").id).toBe("circuit");
  });
});

describe.each(THEMES.map((t) => t.id))("every line style on %s", (themeId) => {
  const renders = LINE_STYLES.map((s) => ({ id: s.id, ...render(s.id, themeId) }));

  it("draws visible links for every edge", () => {
    for (const r of renders) {
      expect(inkShare(r.data, r.sea), r.id).toBeGreaterThan(0.01);
      expect(new Set(r.scene.paths.map((p) => p.key)).size, r.id).toBe(sampleNetwork().edges.length);
      expect(r.scene.nodes).toHaveLength(sampleNetwork().nodes.length);
    }
  });

  it("gives each style its own look", () => {
    for (let i = 0; i < renders.length; i++) {
      for (let j = i + 1; j < renders.length; j++) {
        expect(imageDistance(renders[i].data, renders[j].data), `${renders[i].id} vs ${renders[j].id}`).toBeGreaterThan(0.6);
      }
    }
  });

  it("hit-tests the painted links and markers", () => {
    for (const r of renders) {
      const path = r.scene.paths.find((p) => p.edge.from === "oxford" && p.edge.to === "mit")!;
      const mid = path.pts[Math.floor(path.pts.length / 2)];
      expect(hitTestFlow(r.scene, mid, 4)?.key, r.id).toBe(path.key);
      const home = r.scene.nodes.find((n) => n.node.role === "home")!;
      expect(hitTestNode(r.scene, { x: home.x, y: home.y })?.node.id).toBe("oxford");
    }
  });

  it("dims everything but the focused institution", () => {
    for (const s of LINE_STYLES) {
      const plain = render(s.id, themeId);
      const focused = render(s.id, themeId, { focus: { nodeId: "tokyo" } });
      expect(focused.scene.paths.filter((p) => p.state === 2).every((p) => p.edge.from === "tokyo" || p.edge.to === "tokyo")).toBe(true);
      const blank = makeCanvas(focused.theme.basemap.sea).pixels();
      expect(imageDistance(focused.data, blank), s.id).toBeLessThan(imageDistance(plain.data, blank) * 0.8);
    }
  });
});

describe("motion", () => {
  it("draws travelling pulses that move over time, and a still frame when frozen", () => {
    const theme = THEMES[0];
    const { scene } = render("pulse", theme.id);
    const frame = (time: number, frozen: boolean) => {
      const { ctx, pixels } = makeCanvas("#000000");
      drawFlowMotion(ctx, scene, { flow: applyPalette(theme.flow, "mint-sky"), time, frozen });
      return pixels();
    };
    expect(inkShare(frame(1, false), [0, 0, 0])).toBeGreaterThan(0.001);
    expect(imageDistance(frame(1, false), frame(2.3, false))).toBeGreaterThan(0.05);
    expect(imageDistance(frame(1, true), frame(9, true))).toBe(0);
  });
});
