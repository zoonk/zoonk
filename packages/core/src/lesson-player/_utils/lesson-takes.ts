import "server-only";
import { type SpokenTake, and, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { stepsOfVersion } from "../../library/lessons/lesson-versions";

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
  version,
}: {
  lessonId: string;
  onlyDisputed?: boolean;
  since: Date;
  userId: string;
  version: number | null;
}): Promise<LessonTake[]> {
  const takes = await prisma.orm.public.SpokenTake.where({ lessonId, surface: "lesson", userId })
    .where((take) => take.createdAt.gte(since))
    .with((rows) => onlyDisputed && rows.where((take) => take.disputedAt.isNotNull()))
    .orderBy([(take) => take.createdAt.asc(), (take) => take.id.asc()])
    .select("context", "createdAt", "disputedAt", "id", "questionId", "targetText", "transcript")
    .all();

  if (takes.length === 0) {
    return [];
  }

  const steps = await prisma.orm.public.Step.where(stepsOfVersion(version))
    .where((row) => and(row.id.in(takes.map((take) => take.questionId)), row.lessonId.eq(lessonId)))
    .select("id")
    .all();

  const stepIds = new Set(steps.map((step) => step.id));

  return takes
    .filter((take) => stepIds.has(take.questionId))
    .map(({ context, ...take }) => ({
      ...take,
      score: isJsonObject(context) && typeof context.score === "number" ? context.score : null,
    }));
}
