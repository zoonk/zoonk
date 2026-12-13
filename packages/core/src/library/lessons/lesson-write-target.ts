import "server-only";
import { prisma } from "@zoonk/db";
import { parseChallengeLessonSpec } from "../challenges/challenge-lesson-spec";
import { type ImageScope, getImageScope } from "./image-scope";

type LessonWriter = "challenge" | "language" | "lesson";

export type LessonWriteTarget = {
  imageScope: ImageScope;
  ownerId: string | null;
  writer: LessonWriter;
};

function getWriter(lesson: { spec: unknown; targetLanguage: string | null }): LessonWriter {
  if (lesson.targetLanguage) {
    return "language";
  }

  return parseChallengeLessonSpec(lesson.spec) ? "challenge" : "lesson";
}

/** Which writer a lesson's content needs, whose it is, and how its pictures are drawn. */
export async function getLessonWriteTarget(lessonId: string): Promise<LessonWriteTarget | null> {
  const lesson = await prisma.lesson.findUnique({
    select: {
      owner: { select: { isAnonymous: true } },
      ownerId: true,
      spec: true,
      targetLanguage: true,
    },
    where: { id: lessonId },
  });

  if (!lesson) {
    return null;
  }

  return { imageScope: getImageScope(lesson), ownerId: lesson.ownerId, writer: getWriter(lesson) };
}

/** How a published lesson's pictures are drawn, for a quality fix that redraws them. */
export async function getLessonImageScope(lessonId: string): Promise<ImageScope> {
  const lesson = await prisma.lesson.findUnique({
    select: { owner: { select: { isAnonymous: true } }, ownerId: true },
    where: { id: lessonId },
  });

  return lesson ? getImageScope(lesson) : null;
}
