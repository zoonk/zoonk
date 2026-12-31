import "server-only";
import { type Lesson, type LibraryVisibility, db } from "@zoonk/db";
import { isReadingLesson } from "../language/reading/reading-lesson-identity";
import { type PrivateTo, toPrivateTo } from "../private-to";
import { type ImageScope, getImageScope } from "./image-scope";

/** `heard`: for children who don't read yet, by a writer of its own. */
type LessonWriter = "heard" | "language" | "lesson" | "reading";

export type LessonWriteTarget = {
  imageScope: ImageScope;
  ownerId: string | null;
  /** Who alone may read it, and so its icons. */
  readers: PrivateTo;
  visibility: LibraryVisibility;
  writer: LessonWriter;
};

function getWriter(lesson: Pick<Lesson, "identityKey" | "stage" | "targetLanguage">): LessonWriter {
  if (lesson.stage === "firstReaders") {
    return "heard";
  }

  if (!lesson.targetLanguage) {
    return "lesson";
  }

  return isReadingLesson(lesson) ? "reading" : "language";
}

/** Which writer a lesson's content needs, whose it is, and how its pictures are drawn. */
export async function getLessonWriteTarget(lessonId: string): Promise<LessonWriteTarget | null> {
  const lesson = await db.query.lessons.findFirst({
    columns: {
      identityKey: true,
      organizationId: true,
      ownerId: true,
      stage: true,
      targetLanguage: true,
      visibility: true,
    },
    where: { id: lessonId },
    with: { owner: { columns: { isAnonymous: true } } },
  });

  if (!lesson) {
    return null;
  }

  return {
    imageScope: getImageScope(lesson),
    ownerId: lesson.ownerId,
    readers: toPrivateTo(lesson),
    visibility: lesson.visibility,
    writer: getWriter(lesson),
  };
}

/** How a published lesson's pictures are drawn, for a quality fix that redraws them. */
export async function getLessonImageScope(lessonId: string): Promise<ImageScope> {
  const lesson = await db.query.lessons.findFirst({
    columns: { visibility: true },
    where: { id: lessonId },
    with: { owner: { columns: { isAnonymous: true } } },
  });

  return lesson ? getImageScope(lesson) : null;
}
