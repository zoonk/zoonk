import "server-only";
import { type Assignment, desc, sql } from "@zoonk/db";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { type listClassmates } from "../attendance/expected-students";
import { countHands } from "../room/tally-room";
import { listRoundTakers } from "../rounds/round-takers";
import { listUncountedTries } from "../tests/list-uncounted-tries";
import { IS_WORK, listRunOut, whereDone } from "../work/done-work";
import { toSchoolDay } from "../work/given-rows";

export type Classmates = Awaited<ReturnType<typeof listClassmates>>;

/** One thing some of a class was given in a term, or the class's next lesson once somebody did it. */
export type Piece = {
  classSubjectId: string;
  /** The day it was given, or the day of a test. */
  day: string;
  /** Enrollments. */
  doneIds: string[];
  forIds: string[];
  /** How many put a hand up, in a question nobody's name is on. */
  hands: number;
  id: string;
  kind: Assignment["kind"];
  lessonId: string | null;
  /** The path it's on, when it's one student's. */
  pathId: string | null;
  /** How each did the last time, by enrollment: nothing of a test this person may not read yet. */
  scores: Map<string, { of: number; right: number }>;
  title: string;
};

const pathSchema = z.object({ id: z.string() });

type Given = Pick<
  Assignment,
  | "classSubjectId"
  | "createdAt"
  | "dueAt"
  | "enrollmentIds"
  | "givenById"
  | "gradeKey"
  | "id"
  | "kind"
  | "lessonId"
  | "opensAt"
  | "path"
  | "roundTestId"
  | "rules"
  | "title"
> & { doneIds: string[] };

/** A test is drafted days before its own. */
export const dayOf = (given: Given, timeZone: string) =>
  toSchoolDay(
    (given.kind === "test" ? (given.dueAt ?? given.opensAt) : null) ?? given.createdAt,
    timeZone,
  );

/** Who did each of these, by enrollment. */
async function readDone(
  db: SchoolsDb,
  { ids, now }: { ids: string[]; now: Date },
): Promise<Map<string, string[]>> {
  const runOut = await listRunOut({ db, now, where: { id: { in: ids } } });

  const { rows } = await db.execute<{ doneIds: string[]; id: string }>(sql`
    SELECT work.assignment_id AS id, array_agg(DISTINCT work.enrollment_id::text) AS "doneIds"
    FROM works work
    WHERE work.assignment_id = ANY (${sql.param(ids)}::uuid[]) AND ${whereDone(runOut)}
    GROUP BY 1`);

  return new Map(rows.map(({ doneIds, id }) => [id, doneIds]));
}

/**
 * What a class worked on in its year, and who did it. What nobody gave, such as the class's next lesson or a test still
 * being drafted, is work once somebody did it.
 */
export async function listGiven({
  classSubjectIds,
  db,
  now,
}: {
  classSubjectIds: string[];
  db: SchoolsDb;
  now: Date;
}): Promise<Given[]> {
  const rows = await db.query.assignments.findMany({
    columns: { content: false },
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where: { ...IS_WORK, classSubjectId: { in: classSubjectIds } },
  });

  const done = await readDone(db, { ids: rows.map(({ id }) => id), now });

  return rows.flatMap((row) => {
    const doneIds = done.get(row.id) ?? [];
    return row.givenById !== null || doneIds.length > 0 ? [{ ...row, doneIds }] : [];
  });
}

/**
 * What each got right of what they answered the first time: in the last try of a test, and of anything else in the last
 * one they ended, since another go they're having takes nothing back. Only a test has an answer with nothing in it.
 */
async function readScores({
  db,
  ids,
  now,
  school,
  teaches,
}: {
  db: SchoolsDb;
  ids: string[];
  now: Date;
  school: SchoolFacts;
  teaches: boolean;
}): Promise<Map<string, Piece["scores"]>> {
  const uncounted = await listUncountedTries({
    db,
    now,
    school,
    teaches,
    where: { id: { in: ids } },
  });

  const { rows } = await db.execute<{
    enrollmentId: string;
    id: string;
    of: number;
    right: number;
  }>(sql`
    SELECT last.assignment_id AS id, last.enrollment_id AS "enrollmentId", own.of, own.right
    FROM (
      SELECT DISTINCT ON (work.assignment_id, work.enrollment_id)
        work.assignment_id, work.enrollment_id, work.id, given.kind
      FROM works work JOIN assignments given ON given.id = work.assignment_id
      WHERE work.assignment_id = ANY (${sql.param(ids)}::uuid[])
        AND work.id <> ALL (${sql.param(uncounted)}::uuid[])
      ORDER BY work.assignment_id, work.enrollment_id,
        (given.kind <> 'test' AND work.state = 'started'), work.try DESC
    ) last CROSS JOIN LATERAL (
      SELECT count(*)::int AS of, (count(*) FILTER (WHERE answer.verdict = 'right'))::int AS "right"
      FROM work_answers answer
      WHERE answer.work_id = last.id AND answer.round = 1 AND answer.verdict IN ('right', 'wrong')
    ) own
    WHERE own.of > 0 OR last.kind = 'test'`);

  return new Map(
    [...Map.groupBy(rows, ({ id }) => id)].map(([id, own]) => [
      id,
      new Map(own.map(({ enrollmentId, of, right }) => [enrollmentId, { of, right }])),
    ]),
  );
}

export async function readPieces({
  db,
  given,
  now,
  school,
  students,
  teaches,
  withScores,
}: {
  db: SchoolsDb;
  given: readonly Given[];
  now: Date;
  school: SchoolFacts;
  students: Classmates;
  teaches: boolean;
  withScores: boolean;
}): Promise<Piece[]> {
  const ids = given.map(({ id }) => id);

  const scores = withScores
    ? await readScores({ db, ids, now, school, teaches })
    : new Map<string, Piece["scores"]>();

  const takers = await listRoundTakers(
    db,
    given.flatMap(({ id, roundTestId }) => (roundTestId ? [id] : [])),
  );

  return given
    .flatMap((one): Piece[] => {
      const named = takers.get(one.id) ?? new Set(one.enrollmentIds);
      const isForAll = named.size === 0 && !one.roundTestId;

      const forIds = students
        .filter(
          ({ enrollmentId, gradeKey }) =>
            named.has(enrollmentId) || (isForAll && (one.gradeKey ?? gradeKey) === gradeKey),
        )
        .map(({ enrollmentId }) => enrollmentId);

      const did = new Set(one.doneIds);
      const doneIds = forIds.filter((id) => did.has(id));
      const isTheirs = (one.givenById === null ? doneIds : forIds).length > 0;

      return isTheirs
        ? [
            {
              classSubjectId: one.classSubjectId,
              day: dayOf(one, school.timeZone),
              doneIds,
              forIds,
              hands: one.kind === "quickCheck" ? countHands(one) : 0,
              id: one.id,
              kind: one.kind,
              lessonId: one.lessonId,
              pathId: pathSchema.safeParse(one.path).data?.id ?? null,
              scores: scores.get(one.id) ?? new Map<string, { of: number; right: number }>(),
              title: one.title ?? "",
            },
          ]
        : [];
    })
    .toSorted((a, b) => b.day.localeCompare(a.day));
}

/** One line of what a class did, as its report lists it: an activity, or everybody's own paths together. */
export type PieceLine = Pick<Piece, "day" | "kind" | "lessonId" | "title"> & {
  /** Null for paths in more than one. */
  classSubjectId: string | null;
  done: number;
  /** Null for the paths, which are as many activities as each student needs. */
  id: string | null;
  of: number;
};

/** How many did each thing. A path is done once its student did all of it. */
export function toPieceLines(pieces: readonly Piece[]): PieceLine[] {
  const onPaths = pieces.filter(({ pathId }) => pathId !== null);
  const [newest] = onPaths;
  const has = new Set(onPaths.flatMap(({ forIds }) => forIds));
  const isInOne = onPaths.every((one) => one.classSubjectId === newest?.classSubjectId);

  const isThrough = (id: string) =>
    onPaths.every(({ doneIds, forIds }) => !forIds.includes(id) || doneIds.includes(id));

  return [
    ...(newest
      ? [
          {
            classSubjectId: isInOne ? newest.classSubjectId : null,
            day: newest.day,
            done: [...has].filter((id) => isThrough(id)).length,
            id: null,
            kind: newest.kind,
            lessonId: null,
            of: has.size,
            title: "",
          },
        ]
      : []),
    ...pieces
      .filter(({ pathId }) => pathId === null)
      .map(({ classSubjectId, day, doneIds, forIds, hands, id, kind, lessonId, title }) => ({
        classSubjectId,
        day,
        done: Math.max(doneIds.length, Math.min(hands, forIds.length)),
        id,
        kind,
        lessonId,
        of: forIds.length,
        title,
      })),
  ];
}
