import "server-only";
import { type Work, type WorkAnswer, asc, foundRow, sql } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type ReadsOf } from "../access/in-schools";

type WorkDb = ReadsOf<"assignments" | "workAnswers" | "works">;

export type HeldWork = {
  /** Oldest first. */
  answers: WorkAnswer[];
  assignment: { id: string; lessonId: string; version: number };
  work: Work;
};

/**
 * One student's work, held until the transaction ends: two tabs, a double tap and an answer that arrives
 * with Finish take turns. What was given is held first, as whoever changes it for a class does. Refused once the
 * year is closed: what it holds is the year's record.
 */
export async function holdWork(db: ReadsOf<"assignments" | "works">, workId: string) {
  await db.execute(sql`
    WITH given AS (
      SELECT id FROM assignments
      WHERE id = (SELECT assignment_id FROM works WHERE id = ${workId}::uuid) FOR SHARE
    ) SELECT id FROM works WHERE id = ${workId}::uuid AND assignment_id = (SELECT id FROM given) FOR UPDATE`);

  const work = await db.query.works.findFirst({ where: { id: workId } });

  if (!work) {
    return null;
  }

  const assignment = foundRow(
    await db.query.assignments.findFirst({
      where: { id: work.assignmentId },
      with: { classSubject: { with: { schoolClass: { with: { year: true } } } } },
    }),
  );

  if (assignment.classSubject.schoolClass.year.state !== "open") {
    return refuse("yearClosed");
  }

  return { assignment, work };
}

/** The same for a try at a lesson, with its answers. Null for a work that isn't there or isn't a lesson's. */
export async function holdLessonWork(db: WorkDb, workId: string): Promise<HeldWork | null> {
  const held = await holdWork(db, workId);

  if (!held) {
    return null;
  }

  const { assignment, work } = held;
  const { id, lessonId, lessonVersion: version } = assignment;

  if (!lessonId || version === null) {
    return null;
  }

  const answers = await db.query.workAnswers.findMany({
    orderBy: (row) => [asc(row.answeredAt), asc(row.id)],
    where: { workId },
  });

  return { answers, assignment: { id, lessonId, version }, work };
}

/** The same, only when it's the lesson and version the screens on their device were read from. */
export async function holdGivenLesson(
  db: WorkDb,
  { given, workId }: { given: { lessonId: string; version: number }; workId: string },
): Promise<HeldWork | null> {
  const held = await holdLessonWork(db, workId);
  const { lessonId, version } = held?.assignment ?? {};
  return lessonId === given.lessonId && version === given.version ? held : null;
}

/** Names one try, so a scene and the order of choices are this work's own and stay put until it ends. */
export function getWorkSeed({
  enrollmentId,
  lessonId,
  round,
}: {
  enrollmentId: string;
  lessonId: string;
  round: number;
}): string {
  return `given:${enrollmentId}:${lessonId}:${round}`;
}
