/** Custom live demos of the M3 chart types. */
import type { MinimapLayer } from "superlight-map";
import type { DemoHandle, DemoMount } from "../demos";

type Mount = (...args: [...Parameters<DemoMount>, extra?: { onClick?: (hit: { layerId: string; key: string; datum?: unknown }) => void }]) => DemoHandle;

export function registerM3(custom: Record<string, DemoMount>, mountLayerDemo: Mount): void {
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
