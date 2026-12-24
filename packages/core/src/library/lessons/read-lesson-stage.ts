import "server-only";
import { prisma } from "@zoonk/db";
import { type ContentStage } from "@zoonk/db/enums";

/** Null for a lesson written for today's readers. */
export async function readLessonStage(lessonId: string): Promise<ContentStage | null> {
  const lesson = await prisma.lesson.findUnique({
    select: { stage: true },
    where: { id: lessonId },
  });

  return lesson?.stage ?? null;
}

/** Zoonk's own and open to everyone: never one that a person or a company keeps. */
export async function isSharedLesson(lessonId: string): Promise<boolean> {
  const found = await prisma.lesson.count({
    where: { id: lessonId, organizationId: null, visibility: "public" },
  });

  return found > 0;
}
