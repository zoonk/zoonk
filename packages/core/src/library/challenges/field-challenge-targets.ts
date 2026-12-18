import "server-only";
import { prisma } from "@zoonk/db";
import { CURRENT_STEPS } from "../lessons/lesson-versions";
import { getOptionPictureRequests, getStepImageRequest } from "../media/_utils/step-image-request";
import { isVariantGenerationExhausted } from "../variants/variant-generation";
import { toVariantKey } from "../variants/variant-keys";

export type FieldChallengeTarget = { field: string; ownerId: null; stepId: string };

/** The shared challenges of these lessons still missing a version for the learner's field. */
export async function listFieldChallengeTargets({
  field,
  lessonIds,
}: {
  field: string;
  lessonIds: readonly string[];
}): Promise<FieldChallengeTarget[]> {
  const key = toVariantKey(field);

  if (lessonIds.length === 0 || !key) {
    return [];
  }

  const steps = await prisma.step.findMany({
    orderBy: { position: "asc" },
    select: {
      content: true,
      id: true,
      kind: true,
      lesson: { select: { ownerId: true } },
      lessonId: true,
      variantGenerations: { where: { key, kind: "field" } },
      variants: { select: { id: true }, where: { key, kind: "field" } },
    },
    where: {
      kind: "challenge",
      lesson: { contentStatus: "completed", ownerId: null },
      lessonId: { in: [...lessonIds] },
      ...CURRENT_STEPS,
    },
  });

  const missing = steps.filter(
    (step) =>
      getOptionPictureRequests(step).length === 0 &&
      !getStepImageRequest(step)?.parts &&
      step.variants.length === 0 &&
      !isVariantGenerationExhausted({
        generation: step.variantGenerations[0],
        ownerId: step.lesson.ownerId,
      }),
  );

  return lessonIds.flatMap((lessonId) =>
    missing
      .filter((step) => step.lessonId === lessonId)
      .map((step) => ({ field, ownerId: null, stepId: step.id })),
  );
}
