import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";

function findLibraryLesson({ lessonId, userId }: { lessonId: string; userId: string }) {
  return db.query.lessons
    .findFirst({
      columns: { spec: false, summary: false },
      where: { ...libraryRowsVisibleTo(userId), contentStatus: "completed", id: lessonId },
    })
    .then((row) => row ?? null);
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
    ? await db.query.chapters.findFirst({
        columns: { description: true, homeCourseId: true, title: true, visibility: true },
        where: { id: lesson.homeChapterId },
        with: { homeCourse: { columns: { description: true, title: true, visibility: true } } },
      })
    : null;

  return { ...lesson, homeChapter };
}

export type QuestionLessonContext = Awaited<ReturnType<typeof loadQuestionLessonContext>>;
