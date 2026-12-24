import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type OwnDb } from "../teams/access/own-db";
import { findGiven, getGivenId, openCourse } from "../teams/lessons/given";
import { type LessonBehind, type PracticeRun } from "./practice-run";

/**
 * The lessons of the course this practice belongs to, for what to try next to open one: the course it was given
 * with, or one of theirs that opens with the same situation. Only what somebody already wrote.
 */
export async function listLessonsBehind(
  { client, db, organizationId }: { client: TransactionClient; db: OwnDb; organizationId: string },
  { situationId, workId }: Pick<PracticeRun, "situationId" | "workId">,
): Promise<LessonBehind[]> {
  const work = workId
    ? await db.teamsWork.findFirst({ where: { id: workId, kind: "training" } })
    : null;

  const training =
    !work && situationId ? await db.teamsTraining.findFirst({ where: { situationId } }) : null;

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
