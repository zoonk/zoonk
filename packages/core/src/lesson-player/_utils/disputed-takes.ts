import "server-only";
import { type SpokenTake, prisma } from "@zoonk/db";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";

export type DisputedTake = Pick<
  SpokenTake,
  "createdAt" | "questionId" | "targetText" | "transcript"
>;

/** Spoken takes the learner said they said right, oldest first, on the screens `loadProgressAnswers` reads; a take still held isn't read. */
export async function loadDisputedTakes({
  lessonId,
  since,
  userId,
  version = null,
}: {
  lessonId: string;
  since: Date;
  userId: string;
  version?: number | null;
}): Promise<DisputedTake[]> {
  const takes = await prisma.spokenTake.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { createdAt: true, questionId: true, targetText: true, transcript: true },
    where: {
      createdAt: { gte: since },
      disputedAt: { not: null },
      lessonId,
      surface: "lesson",
      userId,
    },
  });

  if (takes.length === 0) {
    return [];
  }

  const steps = await prisma.step.findMany({
    select: { id: true },
    where: {
      id: { in: takes.map((take) => take.questionId) },
      lessonId,
      ...(version === null ? CURRENT_STEPS : { version }),
    },
  });

  const stepIds = new Set(steps.map((step) => step.id));
  return takes.filter((take) => stepIds.has(take.questionId));
}
