import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type OwnDb } from "../teams/access/own-db";
import { findGiven, getGivenId, openCourse } from "../teams/lessons/given";
import { type LessonBehind, type PracticeRun } from "./practice-run";

export async function listLessonsBehind(
  { client, db, organizationId }: { client: TransactionClient; db: OwnDb; organizationId: string },
  { situationId, workId }: Pick<PracticeRun, "situationId" | "workId">,
): Promise<LessonBehind[]> {
  const work = workId
    ? await db.query.teamsWorks.findFirst({ where: { id: workId, kind: "training" } })
    : null;

  const training =
    !work && situationId
      ? await db.query.teamsTrainings.findFirst({ where: { situationId } })
      : null;

  const givenId = work?.id ?? training?.id;
  const given = givenId ? await findGiven(db, givenId) : null;
  const course = given && (await openCourse({ client, db, organizationId }, given));

  return course
    ? course.lessons
        .filter(({ isCheck, version }) => version !== null && !isCheck)
        .map(({ id, minutes, title }) => ({
          givenId: getGivenId(course),
          lessonId: id,
          minutes,
          title,
        }))
    : [];
}
