export function preloadMapVisual() {
  return import("../visuals/map-visual").then(({ MapVisualView }) => ({ default: MapVisualView }));
}
