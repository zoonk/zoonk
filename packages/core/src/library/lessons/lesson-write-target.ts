import "server-only";
import { type LibraryVisibility, prisma } from "@zoonk/db";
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
  const lesson = await prisma.lesson.findUnique({
    select: {
      owner: { select: { isAnonymous: true } },
      ownerId: true,
      targetLanguage: true,
      visibility: true,
    },
    where: { id: lessonId },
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
  const lesson = await prisma.lesson.findUnique({
    select: { owner: { select: { isAnonymous: true } }, visibility: true },
    where: { id: lessonId },
  });

  return lesson ? getImageScope(lesson) : null;
}
