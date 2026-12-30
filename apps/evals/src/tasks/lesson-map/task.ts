import { SHARED_LIBRARY_IMAGE } from "@/lib/image-files";
import { createFixedScore, scoreCheckShare } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { type Reasoning } from "@zoonk/ai/provider-options";
import { generateLessonMap } from "@zoonk/ai/tasks/images/lesson-map";
import { type LessonMap } from "@zoonk/ai/tasks/images/lesson-map-schema";
import { DiagramFlawError } from "@zoonk/core/library/media/_utils/diagram-shapes";
import { renderMap } from "@zoonk/core/library/media/_utils/render-map";
import { safeAsync } from "@zoonk/utils/error";
import { type LessonMapExpectation, type LessonMapInput, TEST_CASES } from "./test-cases";

type LessonMapOutput = { flaw: string | null; map: LessonMap };
type Check = { label: string; passed: boolean };
type Spot = [number, number];

const REFUSED_SCORE = 1;

/** A spot this many degrees off still lands on the right city at the scale it's drawn. */
const POINT_SLACK = 0.35;

/** A route may cut a corner by this many degrees and still pass its strait. */
const ROUTE_SLACK = 3;

const ROUTE_STEPS = 40;
const FULL_TURN = 360;

function longitudeGap(first: number, second: number): number {
  const gap = Math.abs(first - second) % FULL_TURN;
  return Math.min(gap, FULL_TURN - gap);
}

function isNear({ first, second, slack }: { first: Spot; second: Spot; slack: number }): boolean {
  return Math.abs(first[0] - second[0]) <= slack && longitudeGap(first[1], second[1]) <= slack;
}

function isInView({ spot: [latitude, longitude], view }: { spot: Spot; view: LessonMap["view"] }) {
  const width = (view.east - view.west + FULL_TURN) % FULL_TURN || FULL_TURN;
  const along = (longitude - view.west + FULL_TURN) % FULL_TURN;
  return latitude >= view.south && latitude <= view.north && along <= width;
}

function spotsAlong({ points }: LessonMap["routes"][number]): Spot[] {
  return points.slice(1).flatMap((to, index) => {
    const from = points[index] ?? to;

    return Array.from({ length: ROUTE_STEPS + 1 }, (_, step): Spot => {
      const share = step / ROUTE_STEPS;

      return [
        from.latitude + (to.latitude - from.latitude) * share,
        from.longitude + (to.longitude - from.longitude) * share,
      ];
    });
  });
}

function placeOf({ map, text }: { map: LessonMap; text: string }) {
  return map.labels.find((label) => label.text === text)?.place;
}

function checkNames({
  expected,
  map,
}: {
  expected: LessonMapExpectation;
  map: LessonMap;
}): Check[] {
  const areas = Object.entries(expected.areas ?? {}).map(([text, codes]) => {
    const place = placeOf({ map, text });

    return {
      label: `"${text}" is on ${JSON.stringify(place)}, not ${codes.join(" ")}`,
      passed:
        place?.kind === "area" && place.codes.toSorted().join(" ") === codes.toSorted().join(" "),
    };
  });

  const insides = (expected.insides ?? []).map(([text, code]) => {
    const place = placeOf({ map, text });

    return {
      label: `"${text}" is at ${JSON.stringify(place)}, not inside ${code}`,
      passed: place?.kind === "inside" && place.codes.join(" ") === code,
    };
  });

  const points = (expected.points ?? []).map(([text, ...spot]) => {
    const place = placeOf({ map, text });

    return {
      label: `"${text}" is at ${JSON.stringify(place)}, not ${spot.join(", ")}`,
      passed:
        place?.kind === "point" &&
        isNear({ first: [place.latitude, place.longitude], second: spot, slack: POINT_SLACK }),
    };
  });

  const legend = (expected.legend ?? []).map((text) => ({
    label: `"${text}" isn't in the legend`,
    passed: placeOf({ map, text })?.kind === "legend",
  }));

  const marks = Object.entries(expected.marks ?? {}).map(([text, mark]) => {
    const place = placeOf({ map, text });

    return {
      label: `"${text}" isn't beside a ${mark}`,
      passed:
        (place?.kind === "point" && place.mark === mark) ||
        (place?.kind === "legend" && place.sample === mark),
    };
  });

  return [...areas, ...insides, ...points, ...legend, ...marks];
}

function checkView({ expected, map }: { expected: LessonMapExpectation; map: LessonMap }): Check[] {
  const { inset, rivers, route = [], shows = [], widest } = expected;
  const width = (map.view.east - map.view.west + FULL_TURN) % FULL_TURN || FULL_TURN;
  const passed = map.routes.flatMap((line) => spotsAlong(line));

  return [
    ...shows.map((spot) => ({
      label: `${spot.join(", ")} is out of view`,
      passed: isInView({ spot, view: map.view }),
    })),
    ...route.map((spot) => ({
      label: `no route passes ${spot.join(", ")}`,
      passed: passed.some((first) => isNear({ first, second: spot, slack: ROUTE_SLACK })),
    })),
    ...(widest ? [{ label: `the view is ${String(width)} wide`, passed: width <= widest }] : []),
    {
      label: "the enlarged part is missing or unasked",
      passed: Boolean(inset) === Boolean(map.inset),
    },
    ...(inset
      ? [
          {
            label: `the enlarged place is ${String(map.inset?.codes.join(" "))}`,
            passed: map.inset?.codes.join(" ") === inset,
          },
        ]
      : []),
    ...(rivers
      ? [
          { label: "the river isn't drawn", passed: map.rivers },
          { label: "a line is drawn over the river", passed: map.routes.length === 0 },
        ]
      : []),
  ];
}

async function generate({
  model,
  reasoning,
  useFallback,
  ...input
}: LessonMapInput & { model: string; reasoning?: Reasoning; useFallback?: boolean }) {
  const { data: map, ...run } = await generateLessonMap({
    alt: input.alt,
    analytics: SHARED_LIBRARY_IMAGE,
    model,
    reasoning,
    scene: input.scene,
    useFallback,
  });

  const { error } = await safeAsync(() =>
    renderMap({ canvas: "landscape", language: input.language, map, scene: input.scene }),
  );

  if (error && !(error instanceof DiagramFlawError)) {
    throw error;
  }

  return { ...run, data: { flaw: error?.message ?? null, map } };
}

const scoreMap: TaskScorer<LessonMapExpectation> = ({ output, testCase }) => {
  const { expected = {} } = testCase;
  const { flaw, map } = JSON.parse(output) as LessonMapOutput;
  const checks = [...checkNames({ expected, map }), ...checkView({ expected, map })];
  const isRight = !flaw && checks.every((check) => check.passed);

  return {
    ...(flaw
      ? createFixedScore({ conclusion: `Can't be drawn: ${flaw}`, score: REFUSED_SCORE })
      : scoreCheckShare(checks)),
    classification: { expected: "right", predicted: isRight ? "right" : "wrong" },
  };
};

export const lessonMapTask: Task<LessonMapInput, LessonMapOutput, LessonMapExpectation> = {
  description: "Choose what a lesson map shows, as place codes and coordinates",
  generate,
  id: "lesson-map",
  name: "Lesson map",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A learner reads where places are off the map drawn from it",
    reason: "A name or a mark on the wrong place teaches something false",
    waits: "Drawn in a workflow after the screens are saved",
  },
  score: scoreMap,
  testCases: TEST_CASES,
};
