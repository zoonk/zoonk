import {
  type MapClass,
  type MapRegion,
  type MapVisual,
  THEMATIC_BASE_MAP_IDS,
} from "@zoonk/ai/tasks/visuals/visual-schema";
import { formatWithUnit } from "@zoonk/utils/math-answer";
import { normalizeString } from "@zoonk/utils/string";
import { type BaseMapIndex, baseMapIndex } from "../activities/base-maps/base-map-index";

export const SUBDIVISION_MAPS: ReadonlySet<string> = new Set([
  "brazil-states",
  "brazil-regions",
  "usa-states",
]);

export function getIndex(baseMapId: string): BaseMapIndex {
  const index = baseMapIndex[baseMapId];

  if (!index) {
    throw new Error(`Missing base map index for ${baseMapId}`);
  }

  return index;
}

/** Only unambiguous spellings: the code itself, a bare subdivision code on its map, or UK. */
export function resolveMapRegionId({ baseMapId, id }: { baseMapId: string; id: string }): string {
  const written = id.trim().toUpperCase();
  const { regions } = getIndex(baseMapId);

  const region =
    regions.find((item) => item.id === written) ??
    regions.find((item) => item.aliases.includes(written));

  return region?.id ?? written;
}

function sameEntry(first: MapRegion, second: MapRegion): boolean {
  return (
    first.value === second.value && normalizeString(first.name) === normalizeString(second.name)
  );
}

/** A region repeated word for word within one class is the same entry written twice. */
function dropRepeats(regions: readonly MapRegion[]): MapRegion[] {
  return regions.filter(
    (region, index) =>
      !regions
        .slice(0, index)
        .some((earlier) => earlier.id === region.id && sameEntry(earlier, region)),
  );
}

function hasAllValues(visual: MapVisual): boolean {
  return visual.classes.every((item) => item.regions.every((region) => region.value !== null));
}

export function hasAnyValue(visual: MapVisual): boolean {
  return visual.classes.some((item) => item.regions.some((region) => region.value !== null));
}

/** Every limit but the last range's: the shape a ranges map with values needs. */
export function getLimits(classes: readonly MapClass[]): number[] | null {
  const limits = classes.slice(0, -1).map((item) => item.upTo);
  return limits.every((limit) => limit !== null) ? limits : null;
}

export function isAscending(values: readonly number[]): boolean {
  return values.every((value, index) => index === 0 || value > (values[index - 1] ?? value));
}

/** A legend written high to low: the open top class first, then limits that fall. */
function reverseDescending(classes: readonly MapClass[]): MapClass[] {
  const [first, ...rest] = classes;
  const limits = rest.map((item) => item.upTo);

  const descends =
    first !== undefined &&
    rest.length > 0 &&
    limits.every((limit) => limit !== null) &&
    (first.upTo === null || first.upTo > (limits[0] ?? first.upTo)) &&
    isAscending(limits.toReversed());

  return descends ? classes.toReversed() : [...classes];
}

/** The class a value falls in: the first whose limit holds it, a value on a limit included. */
export function findClassFor({
  classes,
  value,
}: {
  classes: readonly MapClass[];
  value: number;
}): number {
  const index = classes.findIndex((item) => item.upTo !== null && value <= item.upTo);

  if (index !== -1) {
    return index;
  }

  const last = classes.length - 1;
  return classes[last]?.upTo === null ? last : -1;
}

export function canPlaceByValue(visual: MapVisual, classes: readonly MapClass[]): boolean {
  const limits = getLimits(classes);

  return (
    visual.scale === "ranges" && hasAllValues(visual) && limits !== null && isAscending(limits)
  );
}

/**
 * Moves each region to the class its value falls in. A move that would leave a class empty is
 * not made, so the problem check sends it back instead of the legend losing a class.
 */
function placeByValue(classes: readonly MapClass[]): MapClass[] {
  const moves = classes.flatMap((item, from) =>
    item.regions.flatMap((region) => {
      const to = region.value === null ? -1 : findClassFor({ classes, value: region.value });
      return to === -1 || to === from ? [] : [{ from, region, to }];
    }),
  );

  const emptied = classes.some(
    (item, index) =>
      moves.filter((move) => move.from === index).length === item.regions.length &&
      !moves.some((move) => move.to === index),
  );

  if (moves.length === 0 || emptied) {
    return [...classes];
  }

  return classes.map((item, index) => ({
    ...item,
    regions: [
      ...item.regions.filter(
        (region) => !moves.some((move) => move.from === index && move.region === region),
      ),
      ...moves.filter((move) => move.to === index).map((move) => move.region),
    ],
  }));
}

function sortRegions({
  language,
  regions,
}: {
  language: string;
  regions: readonly MapRegion[];
}): MapRegion[] {
  const collator = new Intl.Collator(language);

  return regions.toSorted(
    (first, second) => collator.compare(first.name, second.name) || (first.id < second.id ? -1 : 1),
  );
}

/** Repairs only what has one reading: id spelling, repeats, order, misplaced values. */
export function normalizeMapVisual({
  language,
  visual,
}: {
  language: string;
  visual: MapVisual;
}): MapVisual {
  const resolved = visual.classes.map((item) => ({
    ...item,
    regions: dropRepeats(
      item.regions.map((region) => ({
        ...region,
        id: resolveMapRegionId({ baseMapId: visual.baseMapId, id: region.id }),
      })),
    ),
  }));

  const ordered = visual.scale === "ranges" ? reverseDescending(resolved) : resolved;
  const placed = canPlaceByValue(visual, ordered) ? placeByValue(ordered) : ordered;

  return {
    ...visual,
    classes: placed.map((item) => ({
      ...item,
      regions: sortRegions({ language, regions: item.regions }),
    })),
    unit: hasAnyValue(visual) ? visual.unit : null,
  };
}

export function formatRegionList(index: BaseMapIndex): string {
  return index.regions
    .filter((region) => region.assignable)
    .map((region) => `${region.id} = ${region.name}`)
    .join(", ");
}

function formatRegion({
  locale,
  region,
  unit,
}: {
  locale: string;
  region: MapRegion;
  unit: string | null;
}): string {
  return region.value === null
    ? region.name
    : `${region.name} ${formatWithUnit({ locale, unit, value: region.value })}`;
}

/** The map as text: its title, then each class's label with the places in it, lowest first. */
export function mapAsList({ locale, visual }: { locale: string; visual: MapVisual }): string[] {
  return [
    visual.title,
    ...visual.classes.map(
      (item) =>
        `${item.label}: ${item.regions.map((region) => formatRegion({ locale, region, unit: visual.unit })).join(", ")}`,
    ),
  ];
}

/**
 * Countries keep one id on every map, so the continents list only the small countries the world
 * map doesn't draw.
 */
export function formatThematicMapIds(): string {
  const world = new Set(getIndex("world").regions.map((region) => region.id));

  return THEMATIC_BASE_MAP_IDS.map((baseMapId) => {
    const index = getIndex(baseMapId);

    if (baseMapId === "world" || SUBDIVISION_MAPS.has(baseMapId)) {
      return `- ${baseMapId}: ${formatRegionList(index)}`;
    }

    const extra = index.regions.filter((region) => region.assignable && !world.has(region.id));
    const more = extra.map((region) => `${region.id} = ${region.name}`).join(", ");

    return `- ${baseMapId}: its continent's countries, with the world map's ids${more ? `, and ${more}` : ""}`;
  }).join("\n");
}
