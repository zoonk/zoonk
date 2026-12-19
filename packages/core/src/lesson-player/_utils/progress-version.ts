import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { findOpenedVersion } from "./lesson-rows";
import { type ProgressRun } from "./lesson-runs";
import { practiceAnswers } from "./practice-answers";
import { readPlaces } from "./saved-place";

export async function findProgressVersion({
  client = prisma,
  lessonId,
  runs,
  userId,
  extraStepIds = [],
}: {
  client?: TransactionClient;
  lessonId: string;
  runs: readonly ProgressRun[];
  userId: string;
  extraStepIds?: readonly string[];
}) {
  const since = runs[0]?.startedAt;

  if (!since) {
    return null;
  }

  const answered = await findOpenedVersion({ client, lessonId, since, userId });

  if (answered !== null) {
    return answered;
  }

  const stepIds = [
    ...extraStepIds,
    ...practiceAnswers(runs).map((item) => item.stepId),
    ...readPlaces(runs).map((place) => place.stepId),
  ];

  if (stepIds.length > 0) {
    const opened = await findOpenedVersion({ client, lessonId, stepIds, userId });

    if (opened !== null) {
      return opened;
    }
  }

  const replaced = await client.step.findFirst({
    orderBy: { retiredAt: "asc" },
    select: { version: true },
    where: { createdAt: { lte: since }, lessonId, retiredAt: { gte: since }, staged: false },
  });

  return replaced?.version ?? null;
}
