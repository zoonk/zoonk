import "server-only";
import { asc, db } from "@zoonk/db";
import { type ContentOwner, LIBRARY_OWNER, sharedLessonsOf } from "../_utils/content-organization";
import { libraryRowsVisibleTo } from "../_utils/library-visibility";
import { readLessonMap } from "../lessons/lesson-map";
import { CURRENT_STEPS } from "../lessons/lesson-versions";
import { isQuickLessonIdentityKey } from "../quick-lessons/quick-lesson-identity";
import { SECOND_TAKE_KEY_WHERE } from "./second-take-identity";

export async function findSecondTakeSource({
  contentOwner = LIBRARY_OWNER,
  language,
  ownerId,
  skillId,
}: {
  contentOwner?: ContentOwner;
  language: string;
  ownerId: string | null;
  skillId: string;
}) {
  const lessons = await db.query.lessons.findMany({
    columns: {
      canDo: true,
      description: true,
      id: true,
      identityKey: true,
      level: true,
      summary: true,
      title: true,
    },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: {
      AND: [ownerId ? libraryRowsVisibleTo(ownerId) : sharedLessonsOf(contentOwner)],
      NOT: SECOND_TAKE_KEY_WHERE,
      contentStatus: "completed",
      language,
      setAsideAt: { isNull: true },
      skills: { skillId },
      steps: CURRENT_STEPS,
      summary: { isNotNull: true },
    },
    with: {
      homeChapter: {
        columns: { title: true },
        with: { homeCourse: { columns: { audience: true, country: true, title: true } } },
      },
    },
  });

  const mapped = lessons.flatMap(({ summary, ...lesson }) => {
    const map = readLessonMap(summary);
    return map ? [{ ...lesson, map }] : [];
  });

  return (
    mapped.find((lesson) => !isQuickLessonIdentityKey(lesson.identityKey)) ?? mapped[0] ?? null
  );
}
