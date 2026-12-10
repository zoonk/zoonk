import { type ExampleMap, type MapRegion } from "@zoonk/ai/tasks/visuals/visual-schema";
import { normalizeString } from "@zoonk/utils/string";
import { type BaseMapRegionIndex } from "../activities/base-maps/base-map-index";
import {
  SUBDIVISION_MAPS,
  canPlaceByValue,
  findClassFor,
  formatRegionList,
  getIndex,
  getLimits,
  hasAnyValue,
  isAscending,
} from "./map-visuals";

const RANGE_CLASSES = { max: 5, min: 2 };
const CATEGORY_CLASSES = { max: 6, min: 1 };

/** Washington, DC is a district, so a map of the states may leave it out. */
const OPTIONAL_REGIONS: ReadonlySet<string> = new Set(["US-DC"]);

const COUNTRY_CODE = /^[A-Z]{2}$/u;

function describeRegion(region: MapRegion): string {
  return `"${region.id}" (${region.name})`;
}

function getIdProblems(visual: ExampleMap): string[] {
  const index = getIndex(visual.baseMapId);
  const known = new Map(index.regions.map((region) => [region.id, region]));
  const regions = visual.classes.flatMap((item) => item.regions);

  const unknown = regions.filter((region) => !known.has(region.id));
  const context = regions.filter((region) => known.get(region.id)?.assignable === false);

  if (unknown.length === 0 && context.length === 0) {
    return [];
  }

  return [
    ...unknown.map(
      (region) =>
        `The map's region ${describeRegion(region)} isn't on the \`${visual.baseMapId}\` map.`,
    ),
    ...context.map(
      (region) =>
        `The map's region ${describeRegion(region)} is drawn only as a neighbor on the \`${visual.baseMapId}\` map, so it can't hold a value or class.`,
    ),
    `Use only these ids on \`${visual.baseMapId}\`, or another stimulus when the data is about places it doesn't draw: ${formatRegionList(index)}.`,
  ];
}

function getDisplayNames(language: string): Intl.DisplayNames | null {
  try {
    return new Intl.DisplayNames([language], { type: "region" });
    // oxlint-disable-next-line zoonk/no-silent-catch -- A language Intl can't name regions in has no names to check against.
  } catch {
    return null;
  }
}

function getKnownNames({
  country,
  displayNames,
  region,
}: {
  country: boolean;
  displayNames: Intl.DisplayNames | null;
  region: BaseMapRegionIndex;
}): string[] {
  const local = country && COUNTRY_CODE.test(region.id) ? displayNames?.of(region.id) : undefined;
  return [region.name, ...(local ? [local] : [])].map((name) => normalizeString(name));
}

function getNameProblems({ language, visual }: { language: string; visual: ExampleMap }): string[] {
  const index = getIndex(visual.baseMapId);
  const country = !SUBDIVISION_MAPS.has(visual.baseMapId);
  const displayNames = getDisplayNames(language);

  const names = new Map(
    index.regions.map((region) => [region.id, getKnownNames({ country, displayNames, region })]),
  );

  return visual.classes.flatMap((item) =>
    item.regions.flatMap((region) => {
      const written = normalizeString(region.name);

      if (written === "") {
        return [`The map's region ${region.id} has no name: give it the place's name.`];
      }

      if (names.get(region.id)?.includes(written) ?? true) {
        return [];
      }

      const other = index.regions.find(
        (candidate) => candidate.id !== region.id && names.get(candidate.id)?.includes(written),
      );

      return other
        ? [
            `The map's region ${describeRegion(region)} is named like ${other.id} (${other.name}): give each region its own id and the name of that place.`,
          ]
        : [];
    }),
  );
}

function getRepeatProblems(visual: ExampleMap): string[] {
  const entries = visual.classes.flatMap((item) =>
    item.regions.map((region) => ({ label: item.label, region })),
  );

  const repeated = [...new Set(entries.map((entry) => entry.region.id))].filter(
    (id) => entries.filter((entry) => entry.region.id === id).length > 1,
  );

  return repeated.map((id) => {
    const labels = entries
      .filter((entry) => entry.region.id === id)
      .map((entry) => `"${entry.label}"`);

    return `The map lists ${id} more than once (${labels.join(", ")}) with different classes or values: give each region one entry.`;
  });
}

function getClassCountProblems(visual: ExampleMap): string[] {
  const limits = visual.scale === "ranges" ? RANGE_CLASSES : CATEGORY_CLASSES;
  const count = visual.classes.length;

  if (count >= limits.min && count <= limits.max) {
    return [];
  }

  return [
    `The map has ${count} ${visual.scale === "ranges" ? "ranges" : "categories"}; a ${visual.scale} map has ${limits.min} to ${limits.max}.`,
  ];
}

function getLabelProblems(visual: ExampleMap): string[] {
  const labels = visual.classes.map((item) => normalizeString(item.label));

  return [
    labels.some((label) => label === "") &&
      "A class of the map has no label: give every class the words its legend entry prints.",
    new Set(labels).size !== labels.length &&
      "Two of the map's classes have the same label: each class's label is its own legend entry.",
  ].filter((problem) => typeof problem === "string");
}

const AMOUNT_LABEL = /\d\s*%|\d\s*[–-]\s*\d|[<>≤≥]\s*\d/u;

function getScaleProblems(visual: ExampleMap): string[] {
  const labels = visual.classes.map((item) => item.label);

  const readsAsRanges =
    visual.scale === "categories" &&
    labels.every((label) => /\d/u.test(label)) &&
    labels.filter((label) => AMOUNT_LABEL.test(label)).length >= 2;

  return readsAsRanges
    ? [
        `The map's categories are amounts in order (${labels.map((label) => `"${label}"`).join(", ")}): make it a \`ranges\` map, listed from the lowest up, so its colors go from light to dark.`,
      ]
    : [];
}

function getLimitShapeProblems(visual: ExampleMap): string[] {
  const limits = visual.classes.map((item) => item.upTo);

  if (visual.scale === "categories") {
    return limits.some((limit) => limit !== null)
      ? [
          "The map's categories have `upTo` limits: only ranges have them, so set every `upTo` to null.",
        ]
      : [];
  }

  const numbered = getLimits(visual.classes);

  if (limits.every((limit) => limit === null)) {
    return hasAnyValue(visual)
      ? [
          "The map gives values but its ranges have no `upTo`: give every range but the last the largest value it holds.",
        ]
      : [];
  }

  if (!numbered) {
    return [
      "Only some of the map's ranges have `upTo`: give every range but the last its largest value, or none of them.",
    ];
  }

  return isAscending(numbered)
    ? []
    : [
        "The map's ranges aren't in order: list them from the lowest to the highest, each `upTo` above the one before.",
      ];
}

function getValueProblems(visual: ExampleMap): string[] {
  const regions = visual.classes.flatMap((item) => item.regions);
  const valued = regions.filter((region) => region.value !== null);

  if (valued.length === 0) {
    return [];
  }

  return [
    visual.scale === "categories" &&
      "The map's categories carry values: values belong to ranges, so set every `value` to null.",
    visual.scale === "ranges" &&
      valued.length < regions.length &&
      "Only some of the map's regions have a value: give every region its value, or none of them.",
    valued.some((region) => !Number.isFinite(region.value)) &&
      "The map has a value that isn't a number.",
  ].filter((problem) => typeof problem === "string");
}

function getPlacementProblems(visual: ExampleMap): string[] {
  if (!canPlaceByValue(visual, visual.classes)) {
    return [];
  }

  return visual.classes.flatMap((item, index) =>
    item.regions.flatMap((region) => {
      const value = region.value ?? 0;
      const to = findClassFor({ classes: visual.classes, value });

      if (to === index) {
        return [];
      }

      if (to === -1) {
        return [
          `${region.name}'s value ${value} is above the map's highest limit: set the last range's \`upTo\` to null or check the value.`,
        ];
      }

      return [
        `${region.name}'s value ${value} falls in "${visual.classes[to]?.label}", not "${item.label}", where it's listed, and moving it would leave "${item.label}" empty: check the value, the limits and the labels against the source.`,
      ];
    }),
  );
}

function getCoverageProblems(visual: ExampleMap): string[] {
  if (visual.scale !== "ranges" || !SUBDIVISION_MAPS.has(visual.baseMapId)) {
    return [];
  }

  const listed = new Set(visual.classes.flatMap((item) => item.regions.map((region) => region.id)));

  const missing = getIndex(visual.baseMapId).regions.filter(
    (region) => region.assignable && !listed.has(region.id) && !OPTIONAL_REGIONS.has(region.id),
  );

  return missing.length === 0
    ? []
    : [
        `A ranges map of \`${visual.baseMapId}\` puts every region in a range, but it leaves out ${missing.map((region) => `${region.id} (${region.name})`).join(", ")}: add them from the same source, or use another stimulus.`,
      ];
}

/** What only the writer can fix, read from the map after `normalizeMapVisual`. */
export function getMapProblems({
  language,
  visual,
}: {
  language: string;
  visual: ExampleMap;
}): string[] {
  return [
    ...getIdProblems(visual),
    ...getNameProblems({ language, visual }),
    ...getRepeatProblems(visual),
    ...getClassCountProblems(visual),
    ...getLabelProblems(visual),
    ...getScaleProblems(visual),
    ...getLimitShapeProblems(visual),
    ...getValueProblems(visual),
    ...getPlacementProblems(visual),
    ...getCoverageProblems(visual),
  ];
}
