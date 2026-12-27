import "server-only";
import { type Assignment, type Work, sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { listRoundTakers } from "../rounds/round-takers";
import { keepsResults } from "../tests/keeps-results";
import { mayReadResults } from "../tests/may-read-results";
import { isTryOver } from "../tests/test-clock";
import { readTestRules } from "../tests/test-rules";
import {
  type AssignmentContent,
  FIRST_VERSION,
  readAssignmentContent,
} from "../work/assignment-content";
import { findLatestTry, isWorkDone } from "../work/work-decision";
import { type ColumnKind, type WorkSays } from "./cell";

export type AskedWork = Pick<
  Assignment,
  | "classSubjectId"
  | "createdAt"
  | "dueAt"
  | "enrollmentIds"
  | "id"
  | "kind"
  | "opensAt"
  | "roundTestId"
  | "rules"
> &
  /** Read only for a test, which is worth what its questions are. */
  Partial<Pick<Assignment, "content">>;

type Try = Pick<
  Work,
  | "assignmentId"
  | "decision"
  | "endsAt"
  | "enrollmentId"
  | "id"
  | "place"
  | "startedAt"
  | "state"
  | "try"
  | "variant"
>;

type Score = { answered: string[]; points: number; waiting: number; workId: string };

/** What a teacher's column makes of each kind of work. The rest counts as homework alone. */
export function toColumnKind({ kind }: Pick<Assignment, "kind">): ColumnKind | null {
  if (kind === "test") {
    return "test";
  }

  return kind === "file" || kind === "writing" || kind === "readAloud" ? "handIn" : null;
}

/** Whether it can be a column of marks. The year's first test says what a class knows, and is never a mark. */
export function canBeColumn({ kind, rules }: Pick<Assignment, "kind" | "rules">): boolean {
  return toColumnKind({ kind }) !== null && !(kind === "test" && readTestRules(rules).isFirst);
}

async function readScores(db: SchoolsDb, testIds: readonly string[]): Promise<Map<string, Score>> {
  const rows = (
    await db.execute<Score>(sql`
    SELECT work_id AS "workId", COALESCE(sum(points), 0)::float AS points,
      count(*) FILTER (WHERE verdict = 'waiting')::int AS waiting, array_agg(question_key) AS answered
    FROM work_answers WHERE assignment_id = ANY(${sql.param([...testIds])}::uuid[]) AND round = 1
    GROUP BY work_id`)
  ).rows;

  return new Map(rows.map((row) => [row.workId, row]));
}

function readTries(db: SchoolsDb, assignmentIds: string[]): Promise<Try[]> {
  return db.query.works.findMany({
    columns: {
      assignmentId: true,
      decision: true,
      endsAt: true,
      enrollmentId: true,
      id: true,
      place: true,
      startedAt: true,
      state: true,
      try: true,
      variant: true,
    },
    where: { assignmentId: { in: assignmentIds } },
  });
}

/** A finished test out of what its own version was worth. A question everyone gets counts for a blank too. */
function toScore({
  content,
  score,
  variant,
}: {
  content: AssignmentContent<"test">;
  score?: Score;
  variant: string;
}) {
  const { questions, versions } = content;
  const asked = new Set(versions[variant]?.map(({ questionId }) => questionId));
  const own = questions.filter(({ id }) => asked.has(id));
  const answered = new Set(score?.answered);

  const given = own.filter(({ everyoneGetsPoints, id }) => everyoneGetsPoints && !answered.has(id));
  const sum = (some: typeof own) => some.reduce((total, { points }) => total + points, 0);

  return { outOf: sum(own), points: (score?.points ?? 0) + sum(given) };
}

export type WorkReader = {
  /** How much of what they were asked by now is done. Work that isn't due and isn't done isn't counted yet. */
  countHomework: (
    enrollmentId: string,
    asked: readonly AskedWork[],
  ) => { done: number; of: number };
  /** Null for work that wasn't given to them. */
  says: (enrollmentId: string, asked: AskedWork) => WorkSays | null;
};

export async function readWorkSays({
  asked,
  db,
  now,
  timeZone,
}: {
  asked: readonly AskedWork[];
  db: SchoolsDb;
  now: Date;
  timeZone: string;
}): Promise<WorkReader> {
  const tests = asked.filter(({ kind }) => kind === "test");

  const copies = tests.filter(({ roundTestId }) => roundTestId !== null);

  const takers = await listRoundTakers(
    db,
    copies.map(({ id }) => id),
  );

  const [works, scores] = await Promise.all([
    readTries(
      db,
      asked.map(({ id }) => id),
    ),
    readScores(
      db,
      tests.map(({ id }) => id),
    ),
  ]);

  const triesOf = Map.groupBy(
    works,
    ({ assignmentId, enrollmentId }) => `${assignmentId}:${enrollmentId}`,
  );

  const contents = new Map<string, AssignmentContent<"test">>();

  function testContent({ id, content }: AskedWork) {
    const known = contents.get(id);

    if (known) {
      return known;
    }

    const parsed = readAssignmentContent({ content, kind: "test" });
    contents.set(id, parsed);
    return parsed;
  }

  const isFor = ({ enrollmentIds, id }: AskedWork, enrollmentId: string) =>
    takers.get(id)?.has(enrollmentId) ??
    (enrollmentIds.length === 0 || enrollmentIds.includes(enrollmentId));

  // Papers and cards are the teacher's to read, so their day going by says nothing of who handed one in.
  const isLate = ({ dueAt, kind, rules }: AskedWork) =>
    dueAt !== null && dueAt < now && (kind !== "test" || readTestRules(rules).way === "screens");

  return {
    countHomework: (enrollmentId, given) => {
      const own = given.filter((one) => isFor(one, enrollmentId));
      const done = own.filter(({ id }) => isWorkDone(triesOf.get(`${id}:${enrollmentId}`) ?? []));
      const late = own.filter((one) => !done.includes(one) && isLate(one));
      return { done: done.length, of: done.length + late.length };
    },
    says: (enrollmentId, one) => {
      if (!isFor(one, enrollmentId)) {
        return null;
      }

      // Done early is nothing to check: there's a mark once it closes.
      if (keepsResults(one, now)) {
        return { is: "notIn", isLate: false };
      }

      const ended = (triesOf.get(`${one.id}:${enrollmentId}`) ?? []).filter((work) =>
        isTryOver({ closesAt: one.dueAt, now, work }),
      );

      const latest = findLatestTry(ended);

      if (!latest) {
        return { is: "notIn", isLate: isLate(one) };
      }

      const score = scores.get(latest.id);

      // More people read a class's marks than teach it.
      const isScored =
        one.kind === "test" &&
        (score?.waiting ?? 0) === 0 &&
        mayReadResults({ now, teaches: false, test: one, timeZone });

      return isScored
        ? {
            is: "scored",
            ...toScore({
              content: testContent(one),
              score,
              variant: latest.variant ?? FIRST_VERSION,
            }),
            workId: latest.id,
          }
        : { is: "in" };
    },
  };
}
