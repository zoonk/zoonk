import { MINUTES_PER_REVIEW } from "../../learner/review-load";
import { toMinutes } from "../block-minutes";
import { type BlockCapsule, toBlockPayload } from "../block-payload";
import { type PlannedBlock, type SessionBuildInput } from "../session-builder";

export function buildReviewBlock({
  capsules,
  input,
}: {
  capsules: readonly BlockCapsule[];
  input: Partial<Pick<SessionBuildInput, "maps" | "reviewPlanItemId" | "reviewPlanItemKey">> &
    Pick<SessionBuildInput, "placementItemIds" | "placementRecheckItemIds" | "weakestReview">;
}): PlannedBlock | null {
  const { placementItemIds, placementRecheckItemIds, weakestReview = false } = input;

  const questions =
    placementItemIds.length + capsules.reduce((sum, capsule) => sum + capsule.itemIds.length, 0);

  if (questions === 0) {
    return null;
  }

  return {
    canDo: null,
    estimatedMinutes: toMinutes(questions * MINUTES_PER_REVIEW),
    kind: "review",
    lessonId: null,
    payload: toBlockPayload({
      capsules: [...capsules],
      placementItemIds: [...placementItemIds],
      ...(placementRecheckItemIds && { placementRecheckItemIds }),
      ...(input.maps?.length && {
        planItemId: input.reviewPlanItemId,
        planItemKey: input.reviewPlanItemKey,
      }),
      skillIds: capsules.flatMap((capsule) => capsule.skillIds),
      weakest: weakestReview,
    }),
  };
}
