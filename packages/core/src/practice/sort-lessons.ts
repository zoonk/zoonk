import { type OwnDb } from "../teams/access/own-db";
import { findGiven } from "../teams/lessons/given";
import { type LessonBehind } from "./practice-run";
import { type PracticeEnd } from "./see-practice";

/**
 * After a practice, a course is only the lessons about what that person missed. The rest show as known and still
 * open. It's kept on their own parts, which the company never reads, and the latest practice decides. A law asks
 * for every lesson, whoever knows it.
 */
export async function sortLessons(
  { db, workId }: { db: OwnDb; workId: string | null },
  { end, review }: { end: PracticeEnd | null; review: { lessons: readonly LessonBehind[] } },
): Promise<void> {
  const given = workId ? await findGiven(db, workId) : null;
  const missed = review.lessons.map(({ lessonId }) => lessonId);
  const didItAll = end?.how === "agreed" && end.goals.every(({ isDone }) => isDone);

  // Something went wrong and no lesson is about it, so nothing says what they know.
  if (!given?.work || given.training.cardId || (missed.length === 0 && !didItAll)) {
    return;
  }

  const ofCourse = { isCheck: false, workId: given.work.id };

  await db.teamsOwnPart.updateMany({
    data: { isOptional: true },
    where: { ...ofCourse, lessonId: { notIn: missed } },
  });

  await db.teamsOwnPart.updateMany({
    data: { isOptional: false },
    where: { ...ofCourse, lessonId: { in: missed } },
  });
}
