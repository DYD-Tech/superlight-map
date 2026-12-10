import type { GeoFeature } from "../map/geoBasemap";

/**
 * Province / city basemaps (D4 in the plan): an optional, per-chart switch.
 * `"auto"` turns province level on when the data or view is about China and
 * off otherwise. The data packs are separate and loaded on demand; none ships
 * in this version, so every request resolves to `"none"` until a pack is
 * registered with {@link registerAdminPack}.
 */
export type Subdivisions = "auto" | "none" | "province" | "city";
export type AdminLevel = "province" | "city";

/** A province- or city-level basemap pack for one country (e.g. "cn-province"). */
export interface AdminPack {
  id: string;
  /** ISO alpha-2 of the country the pack covers, e.g. "CN". */
  country: string;
  level: AdminLevel;
  /** Polygons with `properties.code` (e.g. GB/T 2260 division code) and `properties.name`. */
  features: GeoFeature[];
  /** Source, licence and boundary notes (shown in docs). */
  source: string;
}

const packs = new Map<string, AdminPack>();

/** Make a pack available to every layer (call once, after loading it). */
export function registerAdminPack(pack: AdminPack): void {
  packs.set(`${pack.country}:${pack.level}`, pack);
}

export function unregisterAdminPacks(): void {
  packs.clear();
}

export function adminPack(country: string, level: AdminLevel): AdminPack | null {
  return packs.get(`${country}:${level}`) ?? null;
}

export interface SubdivisionResolution {
  requested: Subdivisions;
  /** What would be drawn if the pack were present. */
  wanted: "none" | AdminLevel;
  /** What is drawn: "none" when the pack is missing. */
  active: "none" | AdminLevel;
  /** The pack in use, if any. */
  pack: AdminPack | null;
  /** True when `wanted` is a level whose pack is not registered (layers draw country level instead). */
  missingPack: boolean;
}

/**
 * Decide the subdivision level for a layer. `context.china` is true when the
 * data or view is about China (e.g. codes are Chinese divisions, or the view
 * is centred on China); `"auto"` then wants province level.
 */
export function resolveSubdivisions(requested: Subdivisions | undefined, context: { china: boolean; country?: string }): SubdivisionResolution {
  const req = requested ?? "auto";
  const wanted: "none" | AdminLevel = req === "auto" ? (context.china ? "province" : "none") : req;
  const country = context.country ?? "CN";
  const pack = wanted === "none" ? null : adminPack(country, wanted);
  return { requested: req, wanted, active: pack ? wanted : "none", pack, missingPack: wanted !== "none" && !pack };
}

/** Rough China test for a view: centre inside China's bounding box. */
export function isChinaView(center: [number, number]): boolean {
  const [lat, lng] = center;
  return lat > 18 && lat < 54 && lng > 73 && lng < 135;
}
