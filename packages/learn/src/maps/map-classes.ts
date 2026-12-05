import { type MapVisual } from "@zoonk/core/library/steps/contract/step-contract";
import { type MapBox, boxCorners, fitViewport } from "./map-viewport";

export type MapTone = { fill: string; swatch: string };

/** Lightest to darkest in light mode; dark mode flips the ramp, so more always reads stronger. */
const RANGE_TONES: readonly MapTone[] = [
  { fill: "fill-viz-step-1", swatch: "bg-viz-step-1" },
  { fill: "fill-viz-step-2", swatch: "bg-viz-step-2" },
  { fill: "fill-viz-step-3", swatch: "bg-viz-step-3" },
  { fill: "fill-viz-step-4", swatch: "bg-viz-step-4" },
  { fill: "fill-viz-step-5", swatch: "bg-viz-step-5" },
];

/** The ramp's steps for each count of ranges, spread so neighbors stay apart. */
/* oxlint-disable no-magic-numbers -- Each count's steps are the design's table. */
const RANGE_STEPS: Readonly<Record<number, readonly number[]>> = {
  1: [3],
  2: [1, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 3, 4],
};
/* oxlint-enable no-magic-numbers */

/** A chart's six series colors, in a chart's order. */
const CATEGORY_TONES: readonly MapTone[] = [
  { fill: "fill-viz-accent", swatch: "bg-viz-accent" },
  { fill: "fill-viz-secondary", swatch: "bg-viz-secondary" },
  { fill: "fill-viz-highlight", swatch: "bg-viz-highlight" },
  { fill: "fill-viz-series-4", swatch: "bg-viz-series-4" },
  { fill: "fill-viz-series-5", swatch: "bg-viz-series-5" },
  { fill: "fill-viz-series-6", swatch: "bg-viz-series-6" },
];

const MUTED: MapTone = { fill: "fill-muted", swatch: "bg-muted" };

/** Each class's tone, in the classes' order (lowest range first). */
export function mapClassTones(visual: Pick<MapVisual, "classes" | "scale">): MapTone[] {
  if (visual.scale === "categories") {
    return visual.classes.map((_, index) => CATEGORY_TONES[index % CATEGORY_TONES.length] ?? MUTED);
  }

  const steps = RANGE_STEPS[visual.classes.length] ?? RANGE_STEPS[5] ?? [];
  return visual.classes.map((_, index) => RANGE_TONES[steps[index] ?? 0] ?? MUTED);
}

export type MapEntry = { classIndex: number; id: string; name: string; value: number | null };

/** Each listed region by id, with the class it falls in. */
export function mapEntries(visual: Pick<MapVisual, "classes">): Map<string, MapEntry> {
  return new Map(
    visual.classes.flatMap((mapClass, classIndex) =>
      mapClass.regions.map((region) => [region.id, { ...region, classIndex }] as const),
    ),
  );
}

/** The regions of a class, by name in the content's language. */
export function sortedRegions(regions: readonly MapEntry[], locale: string): MapEntry[] {
  const collator = new Intl.Collator(locale);
  return regions.toSorted((a, b) => collator.compare(a.name, b.name) || a.id.localeCompare(b.id));
}

/** Questions put the legend beside the map only when the map is about as tall as it is wide. */
export const SIDE_LEGEND_MIN_ASPECT = 0.85;

/** Room left around the listed regions, as a share of their span. */
const REGION_MARGIN = 0.08;

/**
 * The part of the drawing a map visual shows: its listed regions with a margin, no closer than the
 * drawing's detail allows. A region the drawing lacks is left out of the crop.
 */
export function mapCrop({
  drawing,
  visual,
}: {
  drawing: {
    height: number;
    maxZoom: number;
    regions: readonly { box: MapBox; id: string }[];
    width: number;
  };
  visual: Pick<MapVisual, "classes">;
}): MapBox {
  const listed = mapEntries(visual);

  return fitViewport({
    map: drawing,
    maxZoom: drawing.maxZoom,
    minAspect: 0,
    points: drawing.regions
      .filter((region) => listed.has(region.id))
      .flatMap((region) => boxCorners(region.box)),
    spread: REGION_MARGIN,
  });
}
