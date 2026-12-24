import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { LESSON_COLUMNS } from "../../library/lessons/lesson-columns";

function findLibraryLesson({ lessonId, userId }: { lessonId: string; userId: string }) {
  return prisma.orm.public.Lesson.where({ contentStatus: "completed", id: lessonId })
    .where(libraryRowsVisibleTo(userId))
    .select(...LESSON_COLUMNS)
    .first();
}

export type LibraryQuestionLesson = NonNullable<Awaited<ReturnType<typeof findLibraryLesson>>>;

type LessonQuestionAccess =
  | { status: "notFound" }
  | { lesson: LibraryQuestionLesson; status: "ready" };

/** Recheck publication and ownership for every operation; claim tutor allowance per answer. */
export async function getLessonQuestionAccess({
  lessonId,
  userId,
}: {
  lessonId: string;
  userId: string;
}): Promise<LessonQuestionAccess> {
  if (!isUuid(lessonId)) {
    return { status: "notFound" };
  }

  const lesson = await findLibraryLesson({ lessonId, userId });

  return lesson ? { lesson, status: "ready" } : { status: "notFound" };
}

export async function loadQuestionLessonContext(lesson: LibraryQuestionLesson) {
  const homeChapter = lesson.homeChapterId
    ? await prisma.orm.public.Chapter.where({ id: lesson.homeChapterId })
        .select("description", "homeCourseId", "title", "visibility")
        .include("homeCourse", (homeCourse) =>
          homeCourse.select("description", "title", "visibility"),
        )
        .first()
    : null;

  return { ...lesson, homeChapter };
}

export type QuestionLessonContext = Awaited<ReturnType<typeof loadQuestionLessonContext>>;
