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
