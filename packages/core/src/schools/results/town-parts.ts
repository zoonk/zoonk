import { z } from "zod";
import { type SchoolFacts } from "../access/school-facts";
import { findSchoolPlace } from "../schools/school-place";
import { type Counted, type TownSquare } from "./read-town-counts";
import { FEWEST_STUDENTS, listShown } from "./small-groups";

const PERCENT = 100;

export const partSchema = z.object({
  /** In points of a hundred, against what can be compared before. Null when nothing can. */
  change: z.int().nullable(),
  /** Of the questions, from 0 to 1. Null for a handful of students. */
  share: z.number().nullable(),
});

type Part = z.output<typeof partSchema>;

const toWhole = ({ asked, right }: { asked: number; right: number }) =>
  Math.round((right / asked) * PERCENT);

const count = (rows: readonly Counted[]) => rows.reduce((sum, { now }) => sum + now.students, 0);

/** How many answered what's compared, on the side where fewer did. */
const countCompared = (rows: readonly Counted[]) =>
  Math.min(
    ...(["before", "now"] as const).map((side) =>
      rows.reduce((sum, { compared }) => sum + (compared?.[side].students ?? 0), 0),
    ),
  );

const idOf = ({ schoolId }: Counted) => schoolId;

/**
 * How many students some numbers are from. One is in several subjects, so of each school's grade it's the subject
 * with the most. Null for a handful.
 */
export function countWhoTook(rows: readonly Counted[]): number | null {
  const byGrade = Map.groupBy(rows, ({ gradeKey, schoolId }) => `${schoolId}:${gradeKey}`);

  const students = [...byGrade.values()].reduce(
    (sum, own) => sum + Math.max(...own.map(({ now }) => now.students)),
    0,
  );

  return students < FEWEST_STUDENTS ? null : students;
}

function add(sides: readonly { asked: number; right: number }[]) {
  return sides.reduce(
    (sum, { asked, right }) => ({ asked: sum.asked + asked, right: sum.right + right }),
    { asked: 0, right: 0 },
  );
}

/** Some schools as one number, and what moved in those that can be compared. */
export function toPart(rows: readonly Counted[]): Part {
  if (count(rows) < FEWEST_STUDENTS) {
    return { change: null, share: null };
  }

  const compared = rows.flatMap((row) => row.compared ?? []);

  return {
    change:
      countCompared(rows) >= FEWEST_STUDENTS
        ? toWhole(add(compared.map(({ now }) => now))) -
          toWhole(add(compared.map(({ before }) => before)))
        : null,
    share: toWhole(add(rows.map(({ now }) => now))) / PERCENT,
  };
}

/** Each school of one group by itself: null for one too small, or that would give a small one away. */
export function toParts(rows: readonly Counted[]): Map<string, Part> {
  const shown = new Set(listShown({ count, idOf, rows }));

  const compared = new Set(
    listShown({ count: countCompared, idOf, rows: rows.filter((row) => row.compared) }),
  );

  return new Map(
    rows.map((row) => {
      const { change, share } = toPart([row]);

      return [
        row.schoolId,
        {
          change: shown.has(row) && compared.has(row) ? change : null,
          share: shown.has(row) ? share : null,
        },
      ];
    }),
  );
}

/** Each once, as the first that has it says it. */
function firstByKey<Named extends { key: string }>(named: readonly Named[]): Named[] {
  return [...Map.groupBy(named, ({ key }) => key).values()].flatMap((same) => same.slice(0, 1));
}

/** What the town's place calls its grades and subjects, and for one only a school has, what that school does. */
export function nameTown({
  counted,
  inside,
  points,
  town,
}: {
  counted: readonly Counted[];
  inside: readonly SchoolFacts[];
  /** How they write, which may be all a grade has in a subject. */
  points: readonly TownSquare[];
  town: SchoolFacts;
}) {
  const [own, ...others] = [town, ...inside].map((school) => findSchoolPlace(school));
  const places = own ? [own, ...others] : others;
  const squares = [...counted, ...points];
  const grades = new Set(squares.map(({ gradeKey }) => gradeKey));
  const taught = new Set(squares.map(({ subjectKey }) => subjectKey));

  return {
    grades: firstByKey(
      places.flatMap(({ stages }) => stages.flatMap((stage) => stage.grades)),
    ).filter(({ key }) => grades.has(key)),
    languages: own?.languages ?? [],
    subjects: firstByKey([
      ...places.flatMap(({ subjects }) => subjects),
      // A course that's a subject goes by its title, which is read outside the schools' records.
      ...[...taught].map((key) => ({ key, name: { en: key } })),
    ]).filter(({ key }) => taught.has(key)),
  };
}

export const isWhole = ({ skillId }: Counted) => skillId === null;
