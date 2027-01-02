import { WRITING_KINDS } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { type Filter, type ResultTally } from "@zoonk/db";
import { z } from "zod";
import { localizedSchema } from "../places/place-schema";
import { writingStageSchema } from "../places/writing-stages-schema";
import { EARLY_KEY, findStagesOf } from "../writing/early-writing";
import { READY_POINTS } from "../writing/rubrics";
import { FEWEST_STUDENTS, listShown } from "./small-groups";

const PERCENT = 100;

export const pointSchema = z.object({
  key: z.string(),
  /** Only texts of this kind are read for it. Null for what every text is, and for how a child learns to write. */
  kind: z.enum(WRITING_KINDS).nullable(),
  /** What part of the students stand at each step, of a hundred, the first step first. */
  levels: z.array(z.int()),
  /** Null for how children come to write, whose steps are stages. */
  name: localizedSchema.nullable(),
  /** What each step of that looks like, where their place still has them. */
  stages: z.array(writingStageSchema.pick({ name: true, sample: true })).nullable(),
  /** Who stands higher than in their own text before. */
  up: z.int(),
});
export type WritingPoint = z.output<typeof pointSchema>;

export const POINT_COLUMNS = {
  aboutKey: true,
  gradeKey: true,
  levels: true,
  month: true,
  schoolId: true,
  students: true,
  subjectKey: true,
  up: true,
} as const;

type StagePlace = Parameters<typeof findStagesOf>[1][number];

export type PointRow = Pick<ResultTally, keyof typeof POINT_COLUMNS>;

const startOfMonth = (day: Date, after = 0) =>
  new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + after, 1));

/** What a school's or a town's writing is counted in: every month these days are part of. */
export function pointsBetween({ from, to }: { from: Date; to: Date }) {
  return {
    about: "point",
    month: { gte: startOfMonth(from), lt: startOfMonth(to, 1) },
  } satisfies Filter<"resultTallies">;
}

const count = (rows: readonly PointRow[]) => rows.reduce((sum, { students }) => sum + students, 0);

/**
 * A child is in several months, so a school is one of them: the latest most of its students wrote in, since a few late
 * pages aren't where a grade stands.
 */
function pickMonths(rows: readonly PointRow[]): PointRow[] {
  return [...Map.groupBy(rows, ({ schoolId }) => schoolId).values()].flatMap((months) => {
    const most = Math.max(...months.map(({ students }) => students));

    return months
      .filter(({ students }) => students * 2 >= most)
      .toSorted((a, b) => (b.month?.getTime() ?? 0) - (a.month?.getTime() ?? 0))
      .slice(0, 1);
  });
}

function toPoint(
  key: string,
  { places, rows }: { places: readonly StagePlace[]; rows: readonly PointRow[] },
): WritingPoint | null {
  const place = READY_POINTS.find((point) => point.key === key);
  const isEarly = key.startsWith(EARLY_KEY);
  const students = count(rows);
  const steps = Math.max(0, ...rows.map(({ levels }) => levels.length));

  return (place || isEarly) && students >= FEWEST_STUDENTS
    ? {
        key,
        kind: place?.kind ?? null,
        levels: Array.from({ length: steps }, (_, index) =>
          Math.round(
            (rows.reduce((sum, { levels }) => sum + (levels[index] ?? 0), 0) / students) * PERCENT,
          ),
        ),
        name: place?.criterion ?? null,
        stages: isEarly
          ? (findStagesOf(key, places)?.map(({ name, sample }) => ({ name, sample })) ?? null)
          : null,
        up: rows.reduce((sum, { up }) => sum + up, 0),
      }
    : null;
}

const placeOf = ({ key }: WritingPoint) => READY_POINTS.findIndex((point) => point.key === key);

/**
 * One grade's writing in a subject, in every school of these rows or in one. A school too small to say, or that would
 * give a small one away, has nothing here, as with everything else in Results.
 */
export function toWritingPoints(
  rows: readonly PointRow[],
  {
    places = [],
    schoolId = null,
  }: { places?: readonly StagePlace[]; schoolId?: string | null } = {},
): WritingPoint[] {
  return [...Map.groupBy(rows, ({ aboutKey }) => aboutKey)]
    .flatMap(([key, own]) => {
      const each = pickMonths(own);
      const shown = listShown({ count, idOf: (row) => row.schoolId, rows: each });
      const asked = schoolId ? shown.filter((row) => row.schoolId === schoolId) : each;
      return toPoint(key, { places, rows: asked }) ?? [];
    })
    .toSorted((a, b) => placeOf(a) - placeOf(b));
}

const keyOf = ({ gradeKey, subjectKey }: { gradeKey: string; subjectKey: string }) =>
  `${gradeKey}:${subjectKey}`;

/** Squares with writing to show and no number, such as a first grade's, which would have no way in. In one school, its own. */
export function addWriting<
  Square extends { gradeKey: string; share: number | null; subjectKey: string },
>(squares: readonly Square[], rows: readonly PointRow[], schoolId: string | null = null) {
  const numbered = new Set(squares.flatMap((one) => (one.share === null ? [] : [keyOf(one)])));

  const writing = [...Map.groupBy(rows, (row) => keyOf(row))].flatMap(([key, [first, ...more]]) =>
    first && !numbered.has(key) && toWritingPoints([first, ...more], { schoolId }).length > 0
      ? [first]
      : [],
  );

  const written = new Set(writing.map((one) => keyOf(one)));

  return {
    squares: squares.filter((one) => !written.has(keyOf(one))),
    writing: writing.map(({ gradeKey, subjectKey }) => ({
      gradeKey,
      isWriting: true as const,
      share: null,
      subjectKey,
    })),
  };
}
