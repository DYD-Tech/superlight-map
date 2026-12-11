import type { LinkBus } from "../core/linkBus";
import type { SuperlightMap } from "./SuperlightMap";

export interface LinkMapOptions {
  /** Layer whose item keys are shared on the bus. */
  layerId: string;
  /** Source name on the bus. Default "map". */
  source?: string;
  /** Map a hit key to the bus key and back (when the layer's keys differ from the other views'). */
  toBus?: (key: string) => string;
  fromBus?: (key: string) => string;
}

/**
 * Link a map layer to a {@link LinkBus}: hovering an item emits "highlight",
 * clicking emits "selection"; highlights from other views light the item on
 * the map. Returns an unlink function.
 */
export function linkMap(map: SuperlightMap, bus: LinkBus, o: LinkMapOptions): () => void {
  const src = o.source ?? "map";
  const toBus = o.toBus ?? ((k: string) => k);
  const fromBus = o.fromBus ?? ((k: string) => k);
  const offs = [
    map.on("hover", (hit) => bus.emit("highlight", hit && hit.layerId === o.layerId ? toBus(hit.key) : null, src)),
    map.on("click", (hit) => {
      if (hit.layerId !== o.layerId) return;
      const k = toBus(hit.key);
      bus.emit("selection", bus.get("selection") === k ? null : k, src);
    }),
    bus.on("highlight", (k, from) => {
      if (from !== src) map.setHighlight(o.layerId, k === null ? null : fromBus(k));
    }),
  ];
  return () => offs.forEach((off) => off());
}
