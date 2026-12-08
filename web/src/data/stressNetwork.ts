import type { FlowEdge, FlowNetwork } from "superlight-map";
import { SAMPLE_NETWORK } from "./sampleNetwork";

/**
 * The sample network grown to `edgeCount` links with deterministic extra
 * edges (no randomness), for the 200-edge smoothness check.
 */
export function stressNetwork(edgeCount: number): FlowNetwork {
  const nodes = SAMPLE_NETWORK.nodes;
  const edges: FlowEdge[] = [...SAMPLE_NETWORK.edges];
  const seen = new Set(edges.map((e) => `${e.kind}:${e.from}>${e.to}`));
  let i = 0;
  while (edges.length < edgeCount && i < 100000) {
    i++;
    const a = nodes[i % nodes.length];
    const b = nodes[(i * 17 + Math.floor(i / nodes.length) * 5 + 3) % nodes.length];
    const kind = i % 3 === 0 ? "citation" : "collaboration";
    const key = `${kind}:${a.id}>${b.id}`;
    if (a.id === b.id || seen.has(key)) continue;
    seen.add(key);
    edges.push({ from: a.id, to: b.id, kind, weight: 1 + ((i * 5) % 9) });
  }
  return { nodes, edges };
}
