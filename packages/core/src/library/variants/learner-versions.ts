import "server-only";
import { type StepKind, type StepVariant, prisma } from "@zoonk/db";
import { findLearnerLessonPlan } from "../_utils/learner-lesson-plan";
import { getGoalField } from "../items/item-field";

/** The learner's field, whose version of a lesson's challenge they see; null sees the shared one. */
export async function loadLearnerField({
  lessonId,
  userId,
}: {
  lessonId: string;
  userId: string;
}): Promise<string | null> {
  const plan = await findLearnerLessonPlan({ lessonId, userId });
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
  field,
  stepIds,
}: {
  field: string | null;
  stepIds: readonly string[];
}): Promise<StepVariant[]> {
  if (!field || stepIds.length === 0) {
    return [];
  }

  return prisma.stepVariant.findMany({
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
>({ lessonId, rows, userId }: { lessonId: string; rows: TRow[]; userId: string }): Promise<TRow[]> {
  const challengeIds = rows.flatMap((row) => (row.kind === "challenge" ? [row.id] : []));

  if (challengeIds.length === 0) {
    return rows;
  }

  const field = await loadLearnerField({ lessonId, userId });
  const versions = await loadLearnerVersions({ field, stepIds: challengeIds });

  if (versions.length === 0) {
    return rows;
  }

  return rows.map((row) => {
    const version = findLearnerVersion({ field, step: row, versions });
    return version ? { ...row, content: version.content, itemId: null } : row;
  });
}
