import { type MapVisualView } from "../visuals/map-visual";

let renderer: Promise<{ MapVisualView: typeof MapVisualView }> | undefined;

export function preloadMapVisual() {
  renderer ??= import("../visuals/map-visual");
  return renderer;
}
