import { describe, expect, it } from "vitest";
import { DEFAULT_PALETTE, PALETTES, THEMES, applyPalette, lightPalette, paletteById } from "../src/index";

const hex = (value: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16) / 255) as [number, number, number];
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.max(c, 0) ** (1 / 2.4) - 0.055);

// Machado, Oliveira & Fernandes 2009, full severity.
const CVD: Record<string, number[][]> = {
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};

function lab(rgb: number[]): number[] {
  const [r, g, b] = rgb.map(lin);
  const xyz = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883];
  const f = xyz.map((v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116));
  return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
}
const deltaE = (a: number[], b: number[]) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
const simulate = (rgb: number[], m: number[][]) => m.map((row) => Math.min(1, Math.max(0, gam(row[0] * lin(rgb[0]) + row[1] * lin(rgb[1]) + row[2] * lin(rgb[2])))));

function hsv(rgb: number[]): { h: number; s: number; v: number } {
  const [r, g, b] = rgb;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max };
}

describe("link palettes", () => {
  it("offers six uniquely named palettes with mint-sky as default", () => {
    expect(PALETTES).toHaveLength(6);
    expect(DEFAULT_PALETTE).toBe("mint-sky");
    expect(new Set(PALETTES.map((p) => p.id)).size).toBe(PALETTES.length);
    expect(paletteById("missing").id).toBe(DEFAULT_PALETTE);
    for (const p of PALETTES) for (const c of [p.collaborator, p.citation, p.tint, p.core]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("keeps the two hues bright and apart for normal and colour-blind vision", () => {
    for (const p of PALETTES) {
      const a = hex(p.collaborator);
      const b = hex(p.citation);
      expect(deltaE(a, b), p.id).toBeGreaterThan(35);
      for (const [name, m] of Object.entries(CVD)) expect(deltaE(simulate(a, m), simulate(b, m)), `${p.id} ${name}`).toBeGreaterThan(24);
      for (const color of [a, b]) expect(lab(color)[0], p.id).toBeGreaterThan(45);
    }
  });

  it("has no gold, amber or brown hue", () => {
    for (const p of PALETTES) {
      for (const color of [p.collaborator, p.citation, p.tint, p.core]) {
        const { h, s, v } = hsv(hex(color));
        expect(h >= 15 && h <= 65 && s > 0.35 && v > 0.25, `${p.id} ${color}`).toBe(false);
      }
    }
  });

  it("overrides only the link colours of a theme", () => {
    for (const theme of THEMES) {
      const applied = applyPalette(theme.flow, "coral-cyan");
      // Light themes re-tone the palette darker (same hue); dark themes use it as is.
      expect(applied.roles.citation).toBe(theme.flow.light ? lightPalette(paletteById("coral-cyan")).citation : "#ff6b81");
      expect(applied.roles.home).toBe(theme.flow.roles.home);
      expect(applied.curvature).toBe(theme.flow.curvature);
      expect(theme.flow.roles.citation).not.toBe("#ff6b81");
    }
  });
});
