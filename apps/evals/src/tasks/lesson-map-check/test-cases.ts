import { type TestCase } from "@/lib/types";
import { imageSceneSchema } from "@zoonk/ai/tasks/images/image-scene-schema";
import { type LessonMap, lessonMapSchema } from "@zoonk/ai/tasks/images/lesson-map-schema";
import { z } from "zod";
import maps from "./maps.json" with { type: "json" };

/** Right maps, looked at one by one, for the 14 requests of `lesson-map` and 13 others. */
const MAPS = z
  .array(
    z.object({
      alt: z.string(),
      id: z.string(),
      language: z.string(),
      map: lessonMapSchema,
      scene: imageSceneSchema,
    }),
  )
  .parse(maps);

export type LessonMapCheckInput = Omit<(typeof MAPS)[number], "id">;
export type LessonMapCheckExpected = { passed: boolean };

/** Seas whose name still lies on them, or on nothing wrong, when it's moved across the map. */
const WIDE_WATERS = new Set([
  "across-the-180th-meridian-pt",
  "equator-and-north-fr",
  "mekong-en",
  "mexico-gulf-es",
]);

/** How far a mark moves, as a share of the view: to another city, or into the sea. */
const MOVED = 0.18;

type Label = LessonMap["labels"][number];
type Mistake = (map: LessonMap, id: string) => LessonMap | null;

function swapPlaces({ kind, map }: { kind: Label["place"]["kind"]; map: LessonMap }) {
  const [first, second] = map.labels.filter(
    ({ inInset, place }) => place.kind === kind && !inInset,
  );

  if (!first || !second) {
    return null;
  }

  const places = new Map([
    [first, second.place],
    [second, first.place],
  ]);

  return {
    ...map,
    labels: map.labels.map((label) => ({ ...label, place: places.get(label) ?? label.place })),
  };
}

const MISTAKES: Record<string, Mistake> = {
  "a mark moved": (map) => {
    const { east, west } = map.view;
    const moved = map.labels.find(({ inInset, place }) => place.kind === "point" && !inInset);

    if (moved?.place.kind !== "point") {
      return null;
    }

    const by = (east - west) * MOVED;
    const { longitude } = moved.place;
    const place = { ...moved.place, longitude: longitude + (longitude + by < east ? by : -by) };

    return {
      ...map,
      labels: map.labels.map((label) => (label === moved ? { ...label, place } : label)),
    };
  },
  "a river traced by a line": (map) => {
    const [start, end] = map.labels.flatMap(({ inInset, place }) =>
      !inInset && (place.kind === "point" || place.kind === "surface") ? [place] : [],
    );

    if (!map.rivers || !start || !end) {
      return null;
    }

    const points = [start, end].map(({ latitude, longitude }) => ({ latitude, longitude }));
    const route = { arrow: true, bySea: false, dashed: false, inInset: false, points };
    return { ...map, routes: [route] };
  },
  "a route turned around": (map) =>
    map.routes.some(({ arrow }) => arrow)
      ? {
          ...map,
          routes: map.routes.map((route) => ({ ...route, points: route.points.toReversed() })),
        }
      : null,
  "a sea's name on land": (map, id) => {
    const { east, north, south, west } = map.view;
    const moved = map.labels.find(({ inInset, place }) => place.kind === "surface" && !inInset);

    if (moved?.place.kind !== "surface" || WIDE_WATERS.has(id)) {
      return null;
    }

    const place = {
      kind: "surface" as const,
      latitude: north + south - moved.place.latitude,
      longitude: west + east - moved.place.longitude,
    };

    return {
      ...map,
      labels: map.labels.map((label) => (label === moved ? { ...label, place } : label)),
    };
  },
  "two countries swapped": (map) => swapPlaces({ kind: "area", map }),
  "two marks swapped": (map) => swapPlaces({ kind: "point", map }),
};

export const TEST_CASES: TestCase<LessonMapCheckExpected, LessonMapCheckInput>[] = MAPS.flatMap(
  ({ id, ...userInput }) => [
    { expected: { passed: true }, id, userInput },
    ...Object.entries(MISTAKES).flatMap(([mistake, make]) => {
      const map = make(userInput.map, id);
      const slug = mistake.replaceAll("'", "").replaceAll(" ", "-");

      return map
        ? [{ expected: { passed: false }, id: `${id}-${slug}`, userInput: { ...userInput, map } }]
        : [];
    }),
  ],
);
