import "server-only";
import { DbNull, prisma } from "@zoonk/db";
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
  const lessons = await prisma.lesson.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      canDo: true,
      description: true,
      homeChapter: {
        select: {
          homeCourse: { select: { audience: true, country: true, format: true, title: true } },
          title: true,
        },
      },
      id: true,
      identityKey: true,
      level: true,
      summary: true,
      targetLanguage: true,
      title: true,
    },
    where: {
      AND: ownerId ? libraryRowsVisibleTo(ownerId) : sharedLessonsOf(contentOwner),
      NOT: SECOND_TAKE_KEY_WHERE,
      contentStatus: "completed",
      language,
      setAsideAt: null,
      skills: { some: { skillId } },
      steps: { some: CURRENT_STEPS },
      summary: { not: DbNull },
    },
  });

  const mapped = lessons.flatMap(({ summary, ...lesson }) => {
    const map = readLessonMap(summary);
    return map ? [{ ...lesson, map }] : [];
  });

  const planned = mapped.filter((lesson) => !isQuickLessonIdentityKey(lesson.identityKey));

  // One second take serves everyone on the skill, so an exam's lesson on a language comes last.
  return (
    planned.find(
      ({ homeChapter, targetLanguage }) =>
        !targetLanguage || homeChapter?.homeCourse?.format === "language",
    ) ??
    planned[0] ??
    mapped[0] ??
    null
  );
}
