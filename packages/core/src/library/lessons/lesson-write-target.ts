import "server-only";
import { type LibraryVisibility, db } from "@zoonk/db";
import { type ImageScope, getImageScope } from "./image-scope";

type LessonWriter = "language" | "lesson";

export type LessonWriteTarget = {
  imageScope: ImageScope;
  ownerId: string | null;
  visibility: LibraryVisibility;
  writer: LessonWriter;
};

/** Which writer a lesson's content needs, whose it is, and how its pictures are drawn. */
export async function getLessonWriteTarget(lessonId: string): Promise<LessonWriteTarget | null> {
  const lesson = await db.query.lessons.findFirst({
    columns: { ownerId: true, targetLanguage: true, visibility: true },
    where: { id: lessonId },
    with: { owner: { columns: { isAnonymous: true } } },
  });

  if (!lesson) {
    return null;
  }

  return {
    imageScope: getImageScope(lesson),
    ownerId: lesson.ownerId,
    visibility: lesson.visibility,
    writer: lesson.targetLanguage ? "language" : "lesson",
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
