/**
 * Demo data for the chart pages and the AI-ready examples. Pure data (no
 * imports) so the build can read it for catalog.json.
 *
 * COUNTRY_PAPERS values are illustrative (invented, ScholarNet-like
 * "co-authored papers by country"), not real statistics. Coordinates of
 * institutions and cities are real.
 */

/** [ISO alpha-2, illustrative papers]. Includes Singapore, Hong Kong, Macau and Malta (dots at 110m). */
export const COUNTRY_PAPERS: [code: string, value: number][] = [
  ["US", 1180], ["CN", 960], ["GB", 640], ["DE", 470], ["JP", 330], ["FR", 390], ["CA", 300], ["IT", 250],
  ["AU", 210], ["IN", 280], ["KR", 240], ["ES", 190], ["NL", 200], ["CH", 220], ["SE", 130], ["BR", 140],
  ["SG", 160], ["HK", 150], ["MO", 22], ["MT", 14], ["IL", 120], ["BE", 110], ["DK", 95], ["AT", 85],
  ["FI", 70], ["NO", 75], ["PL", 80], ["PT", 60], ["IE", 55], ["RU", 90], ["TR", 65], ["IR", 50],
  ["MX", 58], ["AR", 34], ["CL", 30], ["ZA", 48], ["EG", 28], ["NG", 18], ["KE", 12], ["SA", 45],
  ["NZ", 40], ["TW", 120], ["TH", 26], ["MY", 32], ["ID", 24], ["VN", 20], ["PK", 22], ["GR", 38],
  ["CZ", 42], ["HU", 25],
];

/** Institutions: [name, lat, lng, papers, type]. Types: 大学 University, 研究所 Institute. */
export const INSTITUTIONS: [name: string, lat: number, lng: number, papers: number, type: "大学" | "研究所"][] = [
  ["University of Oxford", 51.754, -1.254, 412, "大学"],
  ["University of Cambridge", 52.204, 0.119, 268, "大学"],
  ["ETH Zurich", 47.376, 8.548, 190, "大学"],
  ["Max Planck Institute", 48.535, 9.06, 120, "研究所"],
  ["Inria Paris", 48.846, 2.344, 75, "研究所"],
  ["MIT", 42.36, -71.094, 240, "大学"],
  ["Stanford University", 37.427, -122.17, 205, "大学"],
  ["University of Toronto", 43.663, -79.396, 130, "大学"],
  ["Tsinghua University", 40.0, 116.326, 220, "大学"],
  ["Peking University", 39.987, 116.306, 150, "大学"],
  ["Chinese Academy of Sciences", 39.98, 116.33, 110, "研究所"],
  ["University of Tokyo", 35.713, 139.762, 160, "大学"],
  ["National University of Singapore", 1.297, 103.776, 140, "大学"],
  ["HKUST", 22.336, 114.263, 90, "大学"],
  ["University of Sydney", -33.889, 151.19, 85, "大学"],
  ["University of São Paulo", -23.561, -46.731, 60, "大学"],
  ["University of Cape Town", -33.958, 18.461, 40, "大学"],
  ["IISc Bangalore", 13.021, 77.567, 70, "研究所"],
  ["Weizmann Institute", 31.907, 34.81, 55, "研究所"],
  ["KAIST", 36.372, 127.36, 80, "大学"],
];

/** Cities for the labels demo: [name zh, name en, lat, lng, priority]. */
export const CITIES: [zh: string, en: string, lat: number, lng: number, priority: number][] = [
  ["伦敦", "London", 51.507, -0.128, 3],
  ["巴黎", "Paris", 48.857, 2.352, 3],
  ["柏林", "Berlin", 52.52, 13.405, 2],
  ["马德里", "Madrid", 40.417, -3.704, 2],
  ["罗马", "Rome", 41.903, 12.496, 2],
  ["莫斯科", "Moscow", 55.756, 37.617, 2],
  ["开罗", "Cairo", 30.044, 31.236, 2],
  ["内罗毕", "Nairobi", -1.286, 36.817, 1],
  ["开普敦", "Cape Town", -33.925, 18.424, 1],
  ["拉各斯", "Lagos", 6.524, 3.379, 1],
  ["迪拜", "Dubai", 25.205, 55.271, 1],
  ["德里", "Delhi", 28.614, 77.209, 2],
  ["北京", "Beijing", 39.904, 116.407, 3],
  ["上海", "Shanghai", 31.23, 121.474, 2],
  ["香港", "Hong Kong", 22.319, 114.169, 1],
  ["东京", "Tokyo", 35.676, 139.65, 3],
  ["首尔", "Seoul", 37.567, 126.978, 2],
  ["新加坡", "Singapore", 1.352, 103.82, 2],
  ["悉尼", "Sydney", -33.869, 151.209, 2],
  ["纽约", "New York", 40.713, -74.006, 3],
  ["多伦多", "Toronto", 43.653, -79.383, 1],
  ["墨西哥城", "Mexico City", 19.433, -99.133, 2],
  ["旧金山", "San Francisco", 37.775, -122.419, 2],
  ["圣保罗", "São Paulo", -23.551, -46.633, 2],
  ["布宜诺斯艾利斯", "Buenos Aires", -34.604, -58.382, 1],
  ["利马", "Lima", -12.046, -77.043, 1],
];
