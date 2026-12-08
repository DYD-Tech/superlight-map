import { afterEach, describe, expect, it } from "vitest";
import { mountShowcase, SAMPLE_POINTS } from "../src/components/Showcase";

afterEach(() => {
  document.body.replaceChildren();
});

describe("showcase", () => {
  it("mounts the map and the sample points", () => {
    const root = document.createElement("div");
    document.body.append(root);
    const { view } = mountShowcase(root);
    expect(root.querySelector("h1")?.textContent).toBe("Superlight Map");
    expect(root.querySelectorAll("#map path.leaflet-interactive")).toHaveLength(SAMPLE_POINTS.length);
    view.destroy();
  });
});
