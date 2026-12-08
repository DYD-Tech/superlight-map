import type { FlowEdge, FlowNetwork, FlowNode } from "superlight-map";

/**
 * Synthetic ScholarNet-style network used by the showcase, tests and the
 * style comparison screenshots: one home institution (Oxford), 47 real
 * institutions at their real coordinates, 38 co-authorship links (7 of them
 * between two other institutions, to exercise crossings) and 23 citation
 * links (citing -> cited). Weights are invented paper counts.
 */
const PLACES: [id: string, name: string, lat: number, lng: number][] = [
  ["oxford", "University of Oxford", 51.754, -1.254],
  ["cambridge", "University of Cambridge", 52.204, 0.119],
  ["ucl", "University College London", 51.524, -0.134],
  ["imperial", "Imperial College London", 51.499, -0.175],
  ["edinburgh", "University of Edinburgh", 55.944, -3.188],
  ["eth", "Swiss Federal Institute of Technology in Zurich", 47.376, 8.548],
  ["epfl", "EPFL", 46.519, 6.566],
  ["mpi", "Max Planck Institute for Intelligent Systems", 48.535, 9.06],
  ["tum", "Technical University of Munich", 48.149, 11.568],
  ["inria", "Inria Paris", 48.846, 2.344],
  ["uva", "University of Amsterdam", 52.356, 4.955],
  ["kuleuven", "KU Leuven", 50.878, 4.7],
  ["copenhagen", "University of Copenhagen", 55.68, 12.572],
  ["kth", "KTH Royal Institute of Technology", 59.35, 18.07],
  ["aalto", "Aalto University", 60.186, 24.828],
  ["upm", "Universidad Politécnica de Madrid", 40.45, -3.73],
  ["polimi", "Politecnico di Milano", 45.478, 9.227],
  ["weizmann", "Weizmann Institute of Science", 31.907, 34.81],
  ["technion", "Technion", 32.777, 35.022],
  ["mit", "Massachusetts Institute of Technology", 42.36, -71.094],
  ["harvard", "Harvard University", 42.377, -71.117],
  ["stanford", "Stanford University", 37.428, -122.17],
  ["berkeley", "University of California, Berkeley", 37.872, -122.259],
  ["cmu", "Carnegie Mellon University", 40.443, -79.943],
  ["toronto", "University of Toronto", 43.663, -79.396],
  ["mila", "Mila (Université de Montréal)", 45.53, -73.613],
  ["nyu", "New York University", 40.729, -73.996],
  ["princeton", "Princeton University", 40.343, -74.651],
  ["uw", "University of Washington", 47.655, -122.308],
  ["caltech", "California Institute of Technology", 34.138, -118.125],
  ["utaustin", "University of Texas at Austin", 30.284, -97.734],
  ["usp", "Universidade de São Paulo", -23.561, -46.731],
  ["tsinghua", "Tsinghua University", 40.0, 116.326],
  ["peking", "Peking University", 39.987, 116.306],
  ["sjtu", "Shanghai Jiao Tong University", 31.025, 121.434],
  ["tokyo", "University of Tokyo", 35.713, 139.762],
  ["kaist", "KAIST", 36.372, 127.36],
  ["nus", "National University of Singapore", 1.297, 103.776],
  ["iisc", "Indian Institute of Science", 13.022, 77.567],
  ["hku", "University of Hong Kong", 22.283, 114.137],
  ["anu", "Australian National University", -35.278, 149.12],
  ["melbourne", "University of Melbourne", -37.798, 144.961],
  ["sydney", "University of Sydney", -33.889, 151.187],
  ["auckland", "University of Auckland", -36.852, 174.769],
  ["capetown", "University of Cape Town", -33.957, 18.461],
  ["kaust", "KAUST", 22.31, 39.1],
  ["helsinki", "University of Helsinki", 60.172, 24.951],
  ["milan", "University of Milan", 45.46, 9.19],
];

const COLLABORATION: [from: string, to: string, weight: number][] = [
  ["oxford", "cambridge", 14], ["oxford", "ucl", 12], ["oxford", "imperial", 9], ["oxford", "edinburgh", 6],
  ["oxford", "eth", 11], ["oxford", "epfl", 5], ["oxford", "mpi", 8], ["oxford", "tum", 4],
  ["oxford", "inria", 7], ["oxford", "uva", 5], ["oxford", "kuleuven", 3], ["oxford", "copenhagen", 4],
  ["oxford", "kth", 2], ["oxford", "mit", 13], ["oxford", "harvard", 7], ["oxford", "stanford", 10],
  ["oxford", "berkeley", 8], ["oxford", "cmu", 6], ["oxford", "toronto", 9], ["oxford", "mila", 7],
  ["oxford", "nyu", 4], ["oxford", "princeton", 3], ["oxford", "uw", 2], ["oxford", "tsinghua", 6],
  ["oxford", "tokyo", 5], ["oxford", "nus", 4], ["oxford", "anu", 3], ["oxford", "melbourne", 2],
  ["oxford", "hku", 2], ["oxford", "kaist", 3], ["oxford", "iisc", 2],
  // Between two other institutions: crossings and shared corridors.
  ["mit", "harvard", 5], ["stanford", "berkeley", 6], ["eth", "epfl", 4], ["toronto", "mila", 3],
  ["mit", "stanford", 4], ["cambridge", "mit", 3], ["tokyo", "kaist", 2],
];

const CITATION: [citing: string, cited: string, weight: number][] = [
  ["peking", "oxford", 6], ["sjtu", "oxford", 4], ["kaust", "oxford", 3], ["sydney", "oxford", 5],
  ["auckland", "oxford", 2], ["capetown", "oxford", 3], ["usp", "oxford", 4], ["utaustin", "oxford", 5],
  ["caltech", "oxford", 6], ["helsinki", "oxford", 3], ["upm", "oxford", 2], ["milan", "oxford", 3],
  ["weizmann", "oxford", 4], ["technion", "oxford", 3], ["aalto", "oxford", 2], ["polimi", "oxford", 2],
  ["oxford", "stanford", 3], ["oxford", "mila", 4], ["oxford", "eth", 3],
  ["caltech", "mit", 3], ["peking", "eth", 2], ["utaustin", "cmu", 2], ["nus", "sjtu", 2],
];

function build(): FlowNetwork {
  const edges: FlowEdge[] = [
    ...COLLABORATION.map(([from, to, weight]): FlowEdge => ({ from, to, weight, kind: "collaboration" })),
    ...CITATION.map(([from, to, weight]): FlowEdge => ({ from, to, weight, kind: "citation" })),
  ];
  const collaborators = new Set(COLLABORATION.flatMap(([a, b]) => [a, b]));
  const weight = new Map<string, number>();
  for (const e of edges) {
    weight.set(e.from, (weight.get(e.from) ?? 0) + e.weight);
    weight.set(e.to, (weight.get(e.to) ?? 0) + e.weight);
  }
  const nodes: FlowNode[] = PLACES.map(([id, name, lat, lng]) => ({
    id,
    name,
    lat,
    lng,
    weight: weight.get(id) ?? 1,
    role: id === "oxford" ? "home" : collaborators.has(id) ? "collaborator" : "citation",
  }));
  return { nodes, edges };
}

export const SAMPLE_NETWORK: FlowNetwork = build();

/** Same view for every style comparison. */
export const SAMPLE_VIEW = { center: [24, 12] as [number, number], zoom: 2.25 };
