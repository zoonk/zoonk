import "server-only";
import { type SpokenTake, asc, db } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { stepsOfVersion } from "../../library/lessons/lesson-versions";
import { wasLineCovered } from "./screen-try";

export type LessonTake = Pick<
  SpokenTake,
  "createdAt" | "disputedAt" | "id" | "questionId" | "targetText" | "transcript"
> & { fromMemory: boolean; score: number | null };

/** Held or disputed takes, oldest first, on the screens that `loadProgressAnswers` reads. */
export async function loadLessonTakes({
  lessonId,
  onlyDisputed = false,
  since,
  userId,
  version,
}: {
  lessonId: string;
  onlyDisputed?: boolean;
  since: Date;
  userId: string;
  version: number | null;
}): Promise<LessonTake[]> {
  const takes = await db.query.spokenTakes.findMany({
    columns: {
      context: true,
      createdAt: true,
      disputedAt: true,
      id: true,
      questionId: true,
      targetText: true,
      transcript: true,
    },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: {
      createdAt: { gte: since },
      ...(onlyDisputed && { disputedAt: { isNotNull: true } }),
      lessonId,
      surface: "lesson",
      userId,
    },
  });

  if (takes.length === 0) {
    return [];
  }

  const steps = await db.query.steps.findMany({
    columns: { id: true },
    where: {
      id: { in: takes.map((take) => take.questionId) },
      lessonId,
      ...stepsOfVersion(version),
    },
  });

  const stepIds = new Set(steps.map((step) => step.id));

  return takes
    .filter((take) => stepIds.has(take.questionId))
    .map(({ context, ...take }) => ({
      ...take,
      fromMemory: wasLineCovered(context),
      score: isJsonObject(context) && typeof context.score === "number" ? context.score : null,
    }));
}
