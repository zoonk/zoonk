import { randomUUID } from "node:crypto";
import { foundRow, tables } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { type SchoolsDb } from "../access/in-schools";

type Answered = {
  /** In the order they said them: R is right and W is wrong. */
  answers: string;
  classId: string;
  classSubjectId: string;
  enrollmentId: string;
  personId: string;
  skillId: string;
  /** When they said the first. */
  startsAt?: Date;
};

/** A practice one student did, whose questions were all about one skill. */
export async function addAnswers(
  db: SchoolsDb,
  {
    answers,
    classId,
    classSubjectId,
    enrollmentId,
    personId,
    skillId,
    startsAt = new Date(),
  }: Answered,
): Promise<{ assignmentId: string; workId: string }> {
  const { id: assignmentId } = foundRow(
    await db
      .insert(tables.assignments)
      .values({ classId, classSubjectId, enrollmentIds: [enrollmentId], kind: "practice" })
      .returning({ id: tables.assignments.id }),
  );

  const after = (index: number) => new Date(startsAt.getTime() + index * MS_PER_MINUTE);

  const { id: workId } = foundRow(
    await db
      .insert(tables.works)
      .values({
        assignmentId,
        classId,
        enrollmentId,
        finishedAt: after(answers.length),
        personId,
        startedAt: startsAt,
        state: "finished",
      })
      .returning({ id: tables.works.id }),
  );

  await db
    .insert(tables.workAnswers)
    .values(
      Array.from(answers, (said, index) => ({
        answeredAt: after(index),
        assignmentId,
        personId,
        questionKey: randomUUID(),
        skillId,
        submissionId: randomUUID(),
        verdict: said === "R" ? ("right" as const) : ("wrong" as const),
        via: "card" as const,
        workId,
      })),
    );

  return { assignmentId, workId };
}
