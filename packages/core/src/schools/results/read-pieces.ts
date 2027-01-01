import "server-only";
import { type Assignment, desc, sql } from "@zoonk/db";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { type listClassmates } from "../attendance/expected-students";
import { countHands } from "../room/tally-room";
import { listRoundTakers } from "../rounds/round-takers";
import { listRunningTries } from "../tests/list-running-tries";
import { listRunOut, whereDone } from "../work/done-work";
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
>;

/** A test is drafted days before its own. */
export const dayOf = (given: Given, timeZone: string) =>
  toSchoolDay(
    (given.kind === "test" ? (given.dueAt ?? given.opensAt) : null) ?? given.createdAt,
    timeZone,
  );

/** What a class was given in its year, but for how a young child writes, which is a check and not their work. */
export function listGiven(db: SchoolsDb, classSubjectIds: string[]): Promise<Given[]> {
  return db.query.assignments.findMany({
    columns: { content: false },
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where: {
      OR: [{ givenById: { isNotNull: true } }, { kind: { ne: "writing" } }],
      classSubjectId: { in: classSubjectIds },
    },
  });
}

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

/** What each got right of what they were asked the first time, in their last try. */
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
  const running = await listRunningTries({ db, now, school, teaches, where: { id: { in: ids } } });

  const { rows } = await db.execute<{
    enrollmentId: string;
    id: string;
    of: number;
    right: number;
  }>(sql`
    SELECT DISTINCT ON (work.assignment_id, work.enrollment_id)
      work.assignment_id AS id, work.enrollment_id AS "enrollmentId", own.of, own.right
    FROM works work
      CROSS JOIN LATERAL (
        SELECT count(*)::int AS of, (count(*) FILTER (WHERE answer.verdict = 'right'))::int AS "right"
        FROM work_answers answer
        WHERE answer.work_id = work.id AND answer.round = 1 AND answer.verdict IN ('right', 'wrong')
      ) own
    WHERE work.assignment_id = ANY (${sql.param(ids)}::uuid[])
      AND work.id <> ALL (${sql.param(running)}::uuid[]) AND own.of > 0
    ORDER BY work.assignment_id, work.enrollment_id, work.try DESC`);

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
  const done = await readDone(db, { ids, now });

  const scores = withScores
    ? await readScores({ db, ids, now, school, teaches })
    : new Map<string, Piece["scores"]>();

  const takers = await listRoundTakers(
    db,
    given.flatMap(({ id, roundTestId }) => (roundTestId ? [id] : [])),
  );

  const pieces = given.map((one): Piece & { isGiven: boolean } => {
    const named = takers.get(one.id) ?? new Set(one.enrollmentIds);
    const isForAll = named.size === 0 && !one.roundTestId;

    const forIds = students
      .filter(
        ({ enrollmentId, gradeKey }) =>
          named.has(enrollmentId) || (isForAll && (one.gradeKey ?? gradeKey) === gradeKey),
      )
      .map(({ enrollmentId }) => enrollmentId);

    const did = new Set(done.get(one.id));

    return {
      classSubjectId: one.classSubjectId,
      day: dayOf(one, school.timeZone),
      doneIds: forIds.filter((id) => did.has(id)),
      forIds,
      hands: one.kind === "quickCheck" ? countHands(one) : 0,
      id: one.id,
      isGiven: one.givenById !== null,
      kind: one.kind,
      lessonId: one.lessonId,
      pathId: pathSchema.safeParse(one.path).data?.id ?? null,
      scores: scores.get(one.id) ?? new Map<string, { of: number; right: number }>(),
      title: one.title ?? "",
    };
  });

  // What nobody gave, such as the class's next lesson or a test still being drafted, is work once somebody did it.
  return pieces
    .filter(({ doneIds, forIds, isGiven }) => (isGiven ? forIds : doneIds).length > 0)
    .map(({ isGiven: _isGiven, ...piece }) => piece)
    .toSorted((a, b) => b.day.localeCompare(a.day));
}
