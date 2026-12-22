import "server-only";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { type AnalyticsPlatform } from "../analytics/shared-properties";
import { claimUsageFor } from "../entitlements/claim-usage";
import { type RefusedUsage } from "../entitlements/contract";
import { loadListeningSkillIds } from "../exams/listening/listening-skills";
import { loadSkillsToConfirm } from "../learner/_utils/load-skill-claims";
import { findGoalFor } from "../learner/_utils/owned-goal";
import { loadCourseStarts } from "../plans/_utils/course-starts";
import { pickPlacementItemSkills } from "./placement-item-skills";

const MAX_TOPICS_PER_RUN = 6;

/** On start, the caller must write each skillId's missing low-guess tap questions. */
export type ClaimQuestionsRequest =
  | { status: "ready" }
  | {
      analytics: {
        distinctId: string;
        goalId: string;
        holdId?: string;
        platform: AnalyticsPlatform | null;
      };
      skillIds: string[];
      status: "start";
    }
  | { decision: RefusedUsage; status: "refused" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/**
 * Internal, for a goal's preparation: `userId` must come from the learner's own write. Decides
 * which claims the plan rests on still have no question to confirm them in the daily Review, in
 * the order the Review asks them, and claims AI help before their tap questions are written. A
 * course placement's own claims are part of the placement it already admitted. A listening skill
 * is confirmed by a recording, which the goal's listening preparation writes.
 */
export async function requestClaimQuestionsFor({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Promise<ClaimQuestionsRequest> {
  const owned = await findGoalFor({ goalId, userId });

  if (owned.status !== "ready") {
    return owned;
  }

  const [claims, listening] = await Promise.all([
    loadSkillsToConfirm({ goalId, userId }),
    loadListeningSkillIds(goalId),
  ]);

  const toConfirm = claims.filter((skillId) => !listening.has(skillId));

  if (toConfirm.length === 0) {
    return { status: "ready" };
  }

  const starts = owned.goal.kind === "learn" ? await loadCourseStarts(goalId) : new Map();

  const { skills } = await pickPlacementItemSkills({
    exceptAnswered: true,
    formats: ["tap"],
    goalId,
    skillIds: toConfirm,
  });

  const missing = skills.slice(0, MAX_TOPICS_PER_RUN).map((skill) => skill.id);

  if (missing.length === 0) {
    return { status: "ready" };
  }

  const analytics = { distinctId: userId, goalId, platform: null };
  const courseMissing = missing.filter((id) => starts.has(id));

  if (courseMissing.length > 0) {
    return { analytics, skillIds: courseMissing, status: "start" };
  }

  // Keyed by what it writes, so a retry or a second preparation of the same questions pays once.
  const decision = await claimUsageFor({
    kind: "assist",
    subject: { goalId },
    targetId: getHashedUuid(`claim-questions:${goalId}:${missing.toSorted().join(",")}`),
    userId,
  });

  if (decision.status === "unauthorized") {
    return decision;
  }

  if (decision.status !== "allowed") {
    return { decision, status: "refused" };
  }

  return {
    analytics: { ...analytics, ...(decision.holdId && { holdId: decision.holdId }) },
    skillIds: missing,
    status: "start",
  };
}
