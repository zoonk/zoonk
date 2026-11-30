import { toBlockPayload } from "../block-payload";
import { type StudyMapRef } from "../map-review-contract";
import { type PlannedBlock, type SessionBuildInput } from "../session-builder";

export function buildMapReviewBlock({
  maps,
  minutes,
  planItemId = null,
  planItemKey = null,
  extra = false,
}: {
  maps: StudyMapRef[];
  minutes: number;
  planItemId?: string | null;
  planItemKey?: string | null;
  extra?: boolean;
}): PlannedBlock {
  return {
    canDo: null,
    estimatedMinutes: Math.min(minutes, maps.length),
    kind: "review",
    lessonId: null,
    payload: toBlockPayload({ extra, maps, planItemId, planItemKey }),
  };
}

export function reserveMapReview(day: SessionBuildInput) {
  if (!day.maps?.length) {
    return null;
  }

  const block = buildMapReviewBlock({
    maps: day.maps,
    minutes: day.dailyMinutes,
    planItemId: day.reviewPlanItemId,
    planItemKey: day.reviewPlanItemKey,
  });

  return {
    block,
    remaining: { ...day, usedMinutes: (day.usedMinutes ?? 0) + block.estimatedMinutes },
  };
}
