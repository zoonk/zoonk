import { MINUTES_PER_REVIEW, REVIEW_SHARE_OF_DAY } from "../../learner/review-load";
import { sumBlockMinutes, toMinutes } from "../block-minutes";
import { type BlockCapsule, toBlockPayload } from "../block-payload";
import { takeReviewCapsules } from "../capsules";
import { type PlannedBlock, type SessionBuildInput } from "../session-builder";

/** Fresh starts reduce review backlog rather than carrying missed reviews into the new day. */
const FRESH_START_REVIEW_FACTOR = 0.5;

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
      ...(input.maps && {
        planItemId: input.reviewPlanItemId,
        planItemKey: input.reviewPlanItemKey,
      }),
      skillIds: capsules.flatMap((capsule) => capsule.skillIds),
      weakest: weakestReview,
    }),
  };
}

/** Checkpoint funding takes priority over the review share. */
export function planDayReview({
  budget,
  checkpointMinutes,
  input,
}: {
  budget: number;
  checkpointMinutes: number;
  input: SessionBuildInput;
}): { review: PlannedBlock | null; reviewInput: SessionBuildInput } {
  const room = Math.max(0, Math.floor((budget - checkpointMinutes) / MINUTES_PER_REVIEW));
  const reviewFactor = input.freshStart ? FRESH_START_REVIEW_FACTOR : 1;

  const reviewInput = { ...input, placementItemIds: input.placementItemIds.slice(0, room) };

  const capsules = takeReviewCapsules({
    capsules: input.capsules,
    maxQuestions: Math.floor((budget * REVIEW_SHARE_OF_DAY * reviewFactor) / MINUTES_PER_REVIEW),
    room:
      Math.floor((budget - checkpointMinutes) / MINUTES_PER_REVIEW) -
      reviewInput.placementItemIds.length,
  });

  return { review: buildReviewBlock({ capsules, input: reviewInput }), reviewInput };
}

/** Review-only days use remaining time rather than a fixed share; weakest-topic reviews stay brief. */
export function fillReview({
  blocks,
  budget,
  input,
  writingMinutes,
}: {
  blocks: readonly PlannedBlock[];
  budget: number;
  input: SessionBuildInput;
  writingMinutes: number;
}): PlannedBlock[] {
  const others = blocks.filter((block) => block.kind !== "review");

  const left = budget - writingMinutes - sumBlockMinutes(others);

  const fillsDay =
    !input.weakestReview &&
    !others.some((block) => block.kind === "learn" || block.payload.itemIds.length > 0);

  const review =
    fillsDay &&
    buildReviewBlock({
      capsules: takeReviewCapsules({
        capsules: input.capsules,
        room: Math.floor(left / MINUTES_PER_REVIEW) - input.placementItemIds.length,
      }),
      input,
    });

  return blocks.map((block) => (review && block.kind === "review" ? review : block));
}
