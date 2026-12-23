import "server-only";
import { type TransactionClient, type Work, type WorkAnswer } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";

type WorkDb = Pick<TransactionClient, "$queryRaw" | "assignment" | "work" | "workAnswer">;

export type HeldWork = {
  /** Oldest first. */
  answers: WorkAnswer[];
  assignment: { id: string; lessonId: string; version: number };
  work: Work;
};

/**
 * One student's try at a lesson, held until the transaction ends: two tabs, a double tap and an answer that
 * arrives with Finish take turns. Null for a work that isn't there or isn't a lesson's. Refused once the
 * year is closed: what it holds is the year's record.
 */
export async function holdLessonWork(db: WorkDb, workId: string): Promise<HeldWork | null> {
  await db.$queryRaw`SELECT id FROM works WHERE id = ${workId}::uuid FOR UPDATE`;
  const work = await db.work.findUnique({ where: { id: workId } });

  if (!work) {
    return null;
  }

  const assignment = await db.assignment.findUnique({
    include: { classSubject: { include: { schoolClass: { include: { year: true } } } } },
    where: { id: work.assignmentId },
  });

  if (!assignment?.lessonId || assignment.lessonVersion === null) {
    return null;
  }

  if (assignment.classSubject.schoolClass.year.state !== "open") {
    return refuse("yearClosed");
  }

  const answers = await db.workAnswer.findMany({
    orderBy: [{ answeredAt: "asc" }, { id: "asc" }],
    where: { workId },
  });

  return {
    answers,
    assignment: {
      id: assignment.id,
      lessonId: assignment.lessonId,
      version: assignment.lessonVersion,
    },
    work,
  };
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
