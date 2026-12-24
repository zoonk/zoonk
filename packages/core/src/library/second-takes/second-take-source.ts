import "server-only";
import { and, not, prisma } from "@zoonk/db";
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
  const lessons = await prisma.orm.public.Lesson.where({
    contentStatus: "completed",
    language,
    setAsideAt: null,
  })
    .where(ownerId ? libraryRowsVisibleTo(ownerId) : sharedLessonsOf(contentOwner))
    .where((lesson, tools) =>
      and(
        not(SECOND_TAKE_KEY_WHERE(lesson, tools)),
        lesson.skills.some({ skillId }),
        lesson.steps.some(CURRENT_STEPS),
        lesson.summary.isNotNull(),
      ),
    )
    .orderBy([(lesson) => lesson.createdAt.asc(), (lesson) => lesson.id.asc()])
    .select("canDo", "description", "id", "identityKey", "level", "summary", "title")
    .include("homeChapter", (chapter) =>
      chapter
        .select("title")
        .include("homeCourse", (course) => course.select("audience", "country", "title")),
    )
    .all();

  const mapped = lessons.flatMap(({ summary, ...lesson }) => {
    const map = readLessonMap(summary);
    return map ? [{ ...lesson, map }] : [];
  });

  return (
    mapped.find((lesson) => !isQuickLessonIdentityKey(lesson.identityKey)) ?? mapped[0] ?? null
  );
}
