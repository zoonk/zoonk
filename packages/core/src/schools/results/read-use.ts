import { type Filter, type ResultTally } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { localizedSchema } from "../places/place-schema";
import { FEWEST_STUDENTS, listShown } from "./small-groups";

/** The first day of a month. */
export const askedMonthSchema = z.iso
  .date()
  .nullable()
  .describe("The first day of a month. The last one with any work when nobody says");

export const useSchema = z.object({
  /** How many pieces of work each student finished, one with another. Null for a handful of students. */
  each: z.number().nullable(),
  /** What part of the students finished or handed in something, from 0 to 1. Null for a handful. */
  share: z.number().nullable(),
});
type Use = z.output<typeof useSchema>;

const namedSchema = z.object({ key: z.string(), name: localizedSchema });

/** One month by grade and subject, whoever's it is. */
export const usePictureSchema = z.object({
  cells: z.array(useSchema.extend({ gradeKey: z.string(), subjectKey: z.string() })),
  grades: z.array(namedSchema.extend({ short: z.string() })),
  languages: z.array(z.string()),
  /** The one it's about. Null while nobody finished anything. */
  month: z.iso.date().nullable(),
  /** The ones with any work, first to last. */
  months: z.array(z.iso.date()),
  subjects: z.array(namedSchema),
});
export type UsePicture = z.output<typeof usePictureSchema>;

/** The same for one grade in one subject, by the classes of a school or the schools of a town. */
export const useSquareSchema = useSchema.extend({
  grade: namedSchema,
  languages: z.array(z.string()),
  month: z.iso.date(),
  /** By name and never by number. */
  parts: z.array(useSchema.extend({ id: z.string(), name: z.string() })),
  /** How many students it's of. Null with it. */
  students: z.int().nullable(),
  subject: namedSchema,
});
export type UseSquare = z.output<typeof useSquareSchema>;

export const USE_COLUMNS = {
  done: true,
  enrolled: true,
  gradeKey: true,
  month: true,
  schoolId: true,
  students: true,
  subjectKey: true,
} as const;

export type UseRow = Pick<ResultTally, keyof typeof USE_COLUMNS>;

/** The months of a school year, or of a town's last ones. */
export const fromMonth = (from: Date) =>
  ({ about: "use", month: { gte: from } }) satisfies Filter<"resultTallies">;

type Counted = Pick<UseRow, "done" | "enrolled" | "students">;

const add = (rows: readonly Counted[], count: keyof Counted) =>
  rows.reduce((sum, row) => sum + row[count], 0);

const PERCENT = 100;
const TENTHS = 10;

/** Groups of different students as one. A whole percent and a tenth: finer says more of who than of how many. */
export function toUse(rows: readonly Counted[]): Use {
  const enrolled = add(rows, "enrolled");

  return enrolled < FEWEST_STUDENTS
    ? { each: null, share: null }
    : {
        each: Math.round((add(rows, "done") / enrolled) * TENTHS) / TENTHS,
        share: Math.round((add(rows, "students") / enrolled) * PERCENT) / PERCENT,
      };
}

/** Each of one group by itself. One that's too small, or that would give a small one away, has no number. */
export function toUseOfEach<Row extends Counted>(
  rows: readonly Row[],
  idOf: (row: Row) => string,
): Map<string, Use> {
  const shown = new Set(listShown({ count: (some) => add(some, "enrolled"), idOf, rows }));
  return new Map(rows.map((row) => [idOf(row), toUse(shown.has(row) ? [row] : [])]));
}

const monthOf = ({ month }: Pick<UseRow, "month">) => (month ? toIsoDay(month) : "");

/** The months somebody did something in, and the one to show: what was asked for, or the last. */
export function pickMonth(rows: readonly UseRow[], asked: string | null) {
  const months = [
    ...new Set(rows.filter(({ done }) => done > 0).map((row) => monthOf(row))),
  ].toSorted();

  const month = months.find((one) => one === asked) ?? months.at(-1) ?? null;
  return { month, months, rows: rows.filter((row) => monthOf(row) === month) };
}

/** What nobody did anything in, such as a subject a school teaches without us, has no place in the picture. */
export function keepUsed<Row extends Pick<UseRow, "done" | "subjectKey">>(rows: readonly Row[]) {
  const used = new Set(rows.filter(({ done }) => done > 0).map(({ subjectKey }) => subjectKey));
  return rows.filter(({ subjectKey }) => used.has(subjectKey));
}

/** The same month by month, first to last, for a file with all of them. */
export function keepUsedMonths(rows: readonly UseRow[]): UseRow[] {
  return [...Map.groupBy(rows, (row) => monthOf(row))]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .flatMap(([, own]) => keepUsed(own));
}

/** Every square of a month. */
export function toUseCells(
  rows: readonly UseRow[],
  /** Some schools' rows of one square as one. */
  toOne: (rows: readonly UseRow[]) => Use = toUse,
): UsePicture["cells"] {
  const squares = Map.groupBy(rows, ({ gradeKey, subjectKey }) => `${gradeKey}:${subjectKey}`);

  return [...squares.values()].flatMap((own) =>
    own.slice(0, 1).map(({ gradeKey, subjectKey }) => ({ ...toOne(own), gradeKey, subjectKey })),
  );
}

/** How many students a square is of, or null for a handful. */
export function countEnrolled(rows: readonly Counted[]): number | null {
  const enrolled = add(rows, "enrolled");
  return enrolled < FEWEST_STUDENTS ? null : enrolled;
}
