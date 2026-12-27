import "server-only";
import { type Filter, type ResultTally, sql, tables } from "@zoonk/db";
import { type SchoolReach } from "../access/reach";
import { type RoundTestToRead } from "./town-rounds";

type Side = { asked: number; right: number; students: number };

/** What one school's grade did in a subject, in all or on one skill. */
export type Counted = {
  /** The same thing now and before, only where it can be compared. */
  compared: { before: Side; now: Side } | null;
  gradeKey: string;
  now: Side;
  schoolId: string;
  /** Null for the whole subject. */
  skillId: string | null;
  subjectKey: string;
};

export type TownSquare = { gradeKey: string; subjectKey: string };

type Asked = {
  /** Whether to say what moved, and each skill. A picture of every grade needs neither. */
  isClose: boolean;
  reach: SchoolReach;
  /** The town's schools today. One that left is in no number of it. */
  schoolIds: string[];
  /** Null for every one. */
  square: TownSquare | null;
};

const tally = tables.resultTallies;

/** A child is in several months, so together they're at least as many as in the largest. */
const COUNTS = {
  asked: sql<number>`sum(${tally.asked})::int`,
  right: sql<number>`sum(${tally.right})::int`,
  students: sql<number>`max(${tally.students})::int`,
};

const PLACE = {
  aboutKey: tally.aboutKey,
  gradeKey: tally.gradeKey,
  schoolId: tally.schoolId,
  subjectKey: tally.subjectKey,
};

const toSide = ({ asked, right, students }: Side): Side => ({ asked, right, students });

const keyOf = (row: Pick<ResultTally, "aboutKey" | "gradeKey" | "schoolId" | "subjectKey">) =>
  [row.schoolId, row.gradeKey, row.subjectKey, row.aboutKey].join(":");

const toPlace = ({
  aboutKey,
  gradeKey,
  schoolId,
  subjectKey,
}: Pick<ResultTally, "aboutKey" | "gradeKey" | "schoolId" | "subjectKey">) => ({
  gradeKey,
  schoolId,
  skillId: aboutKey || null,
  subjectKey,
});

/** What students were asked every day in the last months, beside as many before them. */
export async function readEveryDay({
  before,
  from,
  isClose,
  reach,
  schoolIds,
  square,
}: Asked & {
  /** The first day of the months before. */
  before: Date;
  /** The first day of the last months. */
  from: Date;
}): Promise<Counted[]> {
  const isNow = sql<boolean>`${tally.month} >= ${from}::date`.as("is_now");

  const rows = await reach.resultTallies
    .select(
      { ...PLACE, ...COUNTS, isNow },
      {
        about: { in: isClose ? ["whole", "skill"] : ["whole"] },
        month: { gte: isClose ? before : from },
        schoolId: { in: schoolIds },
        ...square,
      },
    )
    .groupBy(tally.schoolId, tally.gradeKey, tally.subjectKey, tally.aboutKey, isNow);

  const earlier = new Map(rows.flatMap((row) => (row.isNow ? [] : [[keyOf(row), row] as const])));

  return rows
    .filter((row) => row.isNow)
    .map((row) => {
      const was = earlier.get(keyOf(row));

      return {
        ...toPlace(row),
        compared: was ? { before: toSide(was), now: toSide(row) } : null,
        now: toSide(row),
      };
    });
}

/** Two questions on something say nothing of how it moved. */
const FEWEST_PAIRS = 3;

/** One test many classes took. What moved comes only from the questions the one before asked too. */
export async function readRound({
  isClose,
  reach,
  schoolIds,
  square,
  tests,
}: Asked & { tests: readonly RoundTestToRead[] }): Promise<Counted[]> {
  const ids = tests.flatMap(({ beforeId, id }) => (beforeId && isClose ? [id, beforeId] : [id]));

  const rows = await reach.resultTallies.findMany({
    columns: {
      about: true,
      aboutKey: true,
      asked: true,
      gradeKey: true,
      right: true,
      roundTestId: true,
      schoolId: true,
      students: true,
      subjectKey: true,
    },
    where: {
      about: { in: isClose ? ["whole", "skill", "question"] : ["whole"] },
      roundTestId: { in: ids },
      schoolId: { in: schoolIds },
      ...square,
    } satisfies Filter<"resultTallies">,
  });

  const find = new Map(rows.map((row) => [`${row.roundTestId}:${row.about}:${keyOf(row)}`, row]));
  const testOf = new Map(tests.map((test) => [test.id, test]));

  return rows.flatMap((row) => {
    const test = testOf.get(row.roundTestId ?? "");

    if (!test || row.about === "question") {
      return [];
    }

    const { aboutKey } = row;

    const question = (testId: string | null, key: string) =>
      find.get(`${testId}:question:${keyOf({ ...row, aboutKey: key })}`);

    const pairs = test.pairs
      .filter(({ skillId }) => row.about === "whole" || skillId === aboutKey)
      .flatMap((pair) => {
        const now = question(test.id, pair.now);
        const before = question(test.beforeId, pair.before);
        return now && before ? [{ before, now }] : [];
      });

    const was = find.get(`${test.beforeId}:whole:${keyOf({ ...row, aboutKey: "" })}`);

    const add = (side: "before" | "now", students: number): Side => ({
      asked: pairs.reduce((sum, pair) => sum + pair[side].asked, 0),
      right: pairs.reduce((sum, pair) => sum + pair[side].right, 0),
      students,
    });

    return [
      {
        ...toPlace(row),
        compared:
          was && pairs.length >= FEWEST_PAIRS
            ? { before: add("before", was.students), now: add("now", row.students) }
            : null,
        now: toSide(row),
      },
    ];
  });
}
