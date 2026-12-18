import "server-only";
import { type StepKind, type StepVariant, type TransactionClient, prisma } from "@zoonk/db";
import { findLearnerLessonPlan } from "../_utils/learner-lesson-plan";
import { getGoalField } from "../items/item-field";

/** The learner's field, whose version of a lesson's challenge they see; null sees the shared one. */
export async function loadLearnerField({
  client,
  lessonId,
  userId,
}: {
  client?: TransactionClient;
  lessonId: string;
  userId: string;
}): Promise<string | null> {
  const plan = await findLearnerLessonPlan({ client, lessonId, userId });
  return plan ? getGoalField(plan.goal.details) : null;
}

export function findLearnerVersion({
  field,
  step,
  versions,
}: {
  field: string | null;
  step: { id: string; kind: StepKind };
  versions: readonly StepVariant[];
}): StepVariant | undefined {
  return field && step.kind === "challenge"
    ? versions.find(
        (version) =>
          version.stepId === step.id && version.kind === "field" && version.key === field,
      )
    : undefined;
}

export async function loadLearnerVersions({
  client = prisma,
  field,
  stepIds,
}: {
  client?: TransactionClient;
  field: string | null;
  stepIds: readonly string[];
}): Promise<StepVariant[]> {
  if (!field || stepIds.length === 0) {
    return [];
  }

  return client.stepVariant.findMany({
    where: { key: field, kind: "field", stepId: { in: [...stepIds] } },
  });
}

export async function withLearnerVersionRows<
  TRow extends {
    content: StepVariant["content"];
    id: string;
    itemId: string | null;
    kind: StepKind;
  },
>({
  client,
  lessonId,
  rows,
  userId,
}: {
  client?: TransactionClient;
  lessonId: string;
  rows: TRow[];
  userId: string;
}): Promise<TRow[]> {
  const challengeIds = rows.flatMap((row) => (row.kind === "challenge" ? [row.id] : []));

  if (challengeIds.length === 0) {
    return rows;
  }

  const field = await loadLearnerField({ client, lessonId, userId });
  const versions = await loadLearnerVersions({ client, field, stepIds: challengeIds });

  if (versions.length === 0) {
    return rows;
  }

  return rows.map((row) => {
    const version = findLearnerVersion({ field, step: row, versions });
    return version ? { ...row, content: version.content, itemId: null } : row;
  });
}
