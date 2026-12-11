// jsdom has no 2D canvas backend: return null quietly (the flow layer then skips painting).
// Painting itself is tested with @napi-rs/canvas in lineStyles.test.ts.
// Node-environment tests (core-entry.test.ts) have no DOM at all.
if (typeof HTMLCanvasElement !== "undefined") HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement["getContext"];
