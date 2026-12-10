import { withLightness } from "../../core/color";
import type { FlowTheme } from "./types";

/**
 * Link palettes, independent of the theme and the line style. Ported from
 * ScholarNet v5. Every pair is luminous on a near-black field, has no gold,
 * amber or brown hue, and stays apart under deuteranopia, protanopia and
 * tritanopia (tests/palettes.test.ts simulates them with Machado et al. 2009).
 */
export interface FlowPalette {
  id: string;
  /** Chinese name shown in the picker. */
  label: string;
  note: string;
  collaborator: string;
  citation: string;
  /** Hub-end tint of luminous gradients. */
  tint: string;
  /** White-hot core of luminous links. */
  core: string;
}

export const PALETTES: FlowPalette[] = [
  { id: "mint-sky", label: "薄荷天际", note: "薄荷绿 + 天蓝，清冷通透", collaborator: "#52ffc8", citation: "#4d9dff", tint: "#dcfff4", core: "#f2fffb" },
  { id: "azure-cyan", label: "深海", note: "亮青 + 钴蓝，同色系冷光", collaborator: "#20f0ff", citation: "#2f6bff", tint: "#c8fbff", core: "#f2feff" },
  { id: "ice-teal", label: "冰晶", note: "冰白青 + 青蓝，单色系靠明暗区分", collaborator: "#b9f6ff", citation: "#1fa7d6", tint: "#ffffff", core: "#ffffff" },
  { id: "electric-ice", label: "电蓝冰白", note: "电光蓝 + 冰白，克制的冷光", collaborator: "#3f7bff", citation: "#dbe9ff", tint: "#8fd6ff", core: "#f4f8ff" },
  { id: "aqua-lime", label: "青柠", note: "水青 + 青柠绿，最有数据可视化的电子感", collaborator: "#1ee3ff", citation: "#b8ff3c", tint: "#d4fff6", core: "#f4fffb" },
  { id: "coral-cyan", label: "珊瑚青", note: "青色 + 珊瑚粉，冷暖对撞", collaborator: "#2ee9ff", citation: "#ff6b81", tint: "#d9fbff", core: "#f4feff" },
];

export const DEFAULT_PALETTE = "mint-sky";

/** A known palette, or the default. */
export function paletteById(id: string | null | undefined): FlowPalette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES.find((p) => p.id === DEFAULT_PALETTE)!;
}

/**
 * The palette's link colours re-toned for a light (paper) background: same
 * hue, darker and slightly less chromatic, so they read on white.
 */
export function lightPalette(p: FlowPalette): FlowPalette {
  return {
    ...p,
    collaborator: withLightness(p.collaborator, 0.6, 0.95),
    citation: withLightness(p.citation, 0.5, 0.95),
    tint: withLightness(p.collaborator, 0.78, 0.6),
    core: "#ffffff",
  };
}

/** `flow` with the palette's link colours. The original object is not changed. */
export function applyPalette(flow: FlowTheme, paletteId: string | null | undefined): FlowTheme {
  const p = flow.light ? lightPalette(paletteById(paletteId)) : paletteById(paletteId);
  return { ...flow, roles: { ...flow.roles, collaborator: p.collaborator, citation: p.citation }, sourceTint: p.tint, core: p.core };
}
