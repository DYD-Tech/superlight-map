/** Custom live demos of the M3 chart types. */
import type { InsetLayer, MinimapLayer } from "superlight-map";
import type { DemoHandle, DemoMount } from "../demos";
import { insetRegion } from "./shared";

type Mount = (...args: [...Parameters<DemoMount>, extra?: { onClick?: (hit: { layerId: string; key: string; datum?: unknown }) => void }]) => DemoHandle;

export function registerM3(custom: Record<string, DemoMount>, mountLayerDemo: Mount): void {
  // Inset: a click inside it focuses (fixed inset) or pans (synced magnifier) the main map.
  custom.inset = (el, id, state, lang) => {
    const handle: DemoHandle = mountLayerDemo(el, id, state, lang, {
      onClick: (hit) => {
        const lm = handle.map?.getLeafletMap();
        if (lm) handle.map?.getLayer<InsetLayer>("inset")?.applyClick(hit as Parameters<InsetLayer["applyClick"]>[0], lm);
      },
    });
    Object.assign(el, { slmHost: handle.map }); // for the site checks
    // Follow mode: start the main map on the chosen region, two levels out, so the magnifier shows it.
    const toRegion = (s: typeof state) => {
      if (s.sync !== true) return;
      const r = insetRegion(s.region);
      handle.map?.getLeafletMap().setView(r.center, Math.max(1, r.zoom - 2), { animate: false });
    };
    toRegion(state);
    const update = handle.update;
    let last = state;
    handle.update = (s) => {
      const moved = s.sync !== last.sync || s.region !== last.region;
      last = s;
      update(s);
      if (moved) toRegion(s);
    };
    return handle;
  };

  // Minimap: the button toggles it, a click on the minimap pans the main map there.
  custom.minimap = (el, id, state, lang) => {
    const handle: DemoHandle = mountLayerDemo(el, id, state, lang, {
      onClick: (hit) => {
        const mm = handle.map?.getLayer<MinimapLayer>("minimap");
        if (!mm || hit.layerId !== mm.id) return;
        if (hit.key === "toggle") mm.toggle();
        else if (hit.key === "jump") {
          const at = hit.datum as { lat: number; lng: number };
          handle.map?.getLeafletMap().panTo([at.lat, at.lng]);
        }
      },
    });
    return handle;
  };
}
