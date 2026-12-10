import { COUNTRY_ROWS } from "../data/countryRows";
import { SMALL_REGIONS } from "../data/smallRegions";
import { countriesGeo, type GeoFeature } from "../map/geoBasemap";

/** One country or territory, by ISO 3166-1. */
export interface CountryInfo {
  /** ISO numeric code as a 3-digit string (world-atlas feature id). */
  numeric: string;
  alpha2: string;
  alpha3: string;
  nameEn: string;
  nameZh: string;
}

const byKey = new Map<string, CountryInfo>();
for (const [numeric, alpha2, alpha3, en, zh] of COUNTRY_ROWS) {
  const info: CountryInfo = { numeric, alpha2, alpha3, nameEn: en, nameZh: zh };
  for (const key of [numeric, alpha2, alpha3, en.toLowerCase(), zh]) if (!byKey.has(key)) byKey.set(key, info);
}
// Common English aliases and the short names Natural Earth uses.
const ALIASES: Record<string, string> = {
  "united states": "US",
  usa: "US",
  "united states of america": "US",
  uk: "GB",
  "united kingdom": "GB",
  russia: "RU",
  "south korea": "KR",
  korea: "KR",
  "north korea": "KP",
  iran: "IR",
  vietnam: "VN",
  "viet nam": "VN",
  syria: "SY",
  laos: "LA",
  bolivia: "BO",
  venezuela: "VE",
  tanzania: "TZ",
  "czech republic": "CZ",
  czechia: "CZ",
  "hong kong": "HK",
  macau: "MO",
  macao: "MO",
  "dem. rep. congo": "CD",
  "democratic republic of the congo": "CD",
  congo: "CG",
  "w. sahara": "EH",
  "bosnia and herz.": "BA",
  "central african rep.": "CF",
  "dominican rep.": "DO",
  "eq. guinea": "GQ",
  "s. sudan": "SS",
  "solomon is.": "SB",
  "falkland is.": "FK",
  "fr. s. antarctic lands": "TF",
  "côte d'ivoire": "CI",
  "ivory coast": "CI",
  turkey: "TR",
  türkiye: "TR",
  moldova: "MD",
  macedonia: "MK",
  "north macedonia": "MK",
  eswatini: "SZ",
  palestine: "PS",
  brunei: "BN",
  taiwan: "TW",
  kosovo: "XK",
  somaliland: "SO",
  "n. cyprus": "CY",
};
for (const [alias, code] of Object.entries(ALIASES)) {
  const info = byKey.get(code);
  if (info && !byKey.has(alias)) byKey.set(alias, info);
}

/**
 * Look up a country by ISO numeric (156 or "156"), alpha-2 ("CN"), alpha-3
 * ("CHN"), English name or Chinese name ("中国"). Case-insensitive for codes
 * and English names. Unknown → null.
 */
export function resolveCountry(code: string | number | null | undefined): CountryInfo | null {
  if (code === null || code === undefined || code === "") return null;
  if (typeof code === "number") return byKey.get(String(code).padStart(3, "0")) ?? null;
  const raw = code.trim();
  if (/^\d{1,3}$/.test(raw)) return byKey.get(raw.padStart(3, "0")) ?? null;
  return byKey.get(raw.toUpperCase()) ?? byKey.get(raw.toLowerCase()) ?? byKey.get(raw) ?? null;
}

/** Country name in the given language, falling back to the code. */
export function countryName(info: CountryInfo | null, lang: "zh" | "en", fallback = ""): string {
  if (!info) return fallback;
  return lang === "zh" ? info.nameZh : info.nameEn;
}

let featureIndex: Map<string, GeoFeature> | null = null;

/** The 110m country polygon for an ISO numeric code (Kosovo, N. Cyprus and Somaliland have no id there). */
export function countryFeature(numeric: string): GeoFeature | null {
  if (!featureIndex) {
    featureIndex = new Map();
    for (const f of countriesGeo.features) {
      const id = (f as GeoFeature & { id?: string }).id;
      if (id) featureIndex.set(id, f);
      else if (f.properties?.name === "Kosovo") featureIndex.set("983", f);
    }
  }
  return featureIndex.get(numeric) ?? null;
}

/** ISO numeric id of a 110m feature (undefined for the few without one). */
export function featureNumeric(f: GeoFeature): string | undefined {
  const id = (f as GeoFeature & { id?: string }).id;
  if (id) return id;
  if (f.properties?.name === "Kosovo") return "983";
  return undefined;
}

const smallIndex = new Map(SMALL_REGIONS.map(([numeric, , lat, lng]) => [numeric, [lat, lng] as [number, number]]));

/**
 * Where to draw a dot for a small country or territory that has no polygon at
 * 110m (Singapore, Hong Kong, Macau, Malta …), or null if it has a polygon or
 * is unknown.
 */
export function smallRegionCentroid(numeric: string): [number, number] | null {
  if (countryFeature(numeric)) return null;
  return smallIndex.get(numeric) ?? null;
}

const centroidCache = new Map<string, [number, number]>();

/** [lat, lng] label anchor of a country: centroid of its largest polygon (or its small-region dot). */
export function countryCentroid(numeric: string): [number, number] | null {
  const cached = centroidCache.get(numeric);
  if (cached) return cached;
  const f = countryFeature(numeric);
  let out: [number, number] | null = null;
  if (f) {
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates as number[][][]] : (f.geometry.coordinates as number[][][][]);
    let best = 0;
    for (const poly of polys) {
      const ring = poly[0];
      let a = 0;
      let cx = 0;
      let cy = 0;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const cross = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
        a += cross;
        cx += (ring[j][0] + ring[i][0]) * cross;
        cy += (ring[j][1] + ring[i][1]) * cross;
      }
      if (Math.abs(a) > best && a !== 0) {
        best = Math.abs(a);
        out = [cy / (3 * a), cx / (3 * a)];
      }
    }
  } else out = smallIndex.get(numeric) ?? null;
  if (out) centroidCache.set(numeric, out);
  return out;
}

/** All ISO rows, for pickers and docs. */
export function allCountries(): CountryInfo[] {
  const seen = new Set<string>();
  const out: CountryInfo[] = [];
  for (const [numeric, alpha2, alpha3, en, zh] of COUNTRY_ROWS) {
    if (seen.has(alpha2)) continue;
    seen.add(alpha2);
    out.push({ numeric, alpha2, alpha3, nameEn: en, nameZh: zh });
  }
  return out;
}
