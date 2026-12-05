import "server-only";
import { type SpokenTake, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";

export type LessonTake = Pick<
  SpokenTake,
  "createdAt" | "disputedAt" | "id" | "questionId" | "targetText" | "transcript"
> & { score: number | null };

/** Held or disputed takes, oldest first, on the screens that `loadProgressAnswers` reads. */
export async function loadLessonTakes({
  lessonId,
  onlyDisputed = false,
  since,
  userId,
  version = null,
}: {
  lessonId: string;
  onlyDisputed?: boolean;
  since: Date;
  userId: string;
  version?: number | null;
}): Promise<LessonTake[]> {
  const takes = await prisma.spokenTake.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      context: true,
      createdAt: true,
      disputedAt: true,
      id: true,
      questionId: true,
      targetText: true,
      transcript: true,
    },
    where: {
      createdAt: { gte: since },
      ...(onlyDisputed && { disputedAt: { not: null } }),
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

  return takes
    .filter((take) => stepIds.has(take.questionId))
    .map(({ context, ...take }) => ({
      ...take,
      score: isJsonObject(context) && typeof context.score === "number" ? context.score : null,
    }));
}
