import "server-only";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { type RefusedUsage } from "../entitlements/contract";
import {
  type QuestionWritingClaim,
  claimQuestionWritingFor,
} from "../entitlements/question-writing";
import { loadListeningSkillIds } from "../exams/listening/listening-skills";
import { loadSkillsToConfirm } from "../learner/_utils/load-skill-claims";
import { findGoalFor } from "../learner/_utils/owned-goal";
import { LOW_GUESS_ANSWERS_TO_SKIP } from "../learner/_utils/placement-guess-rate";
import { loadCourseStarts } from "../plans/_utils/course-starts";
import { pickPlacementItemSkills } from "./placement-item-skills";

const MAX_TOPICS_PER_RUN = 6;

/**
 * On start, the caller must write each skillId's missing low-guess tap questions, with every call on
 * `holdId` when a company pays, and end that hold and `claim`.
 */
export type ClaimQuestionsRequest =
  | { status: "ready" }
  | { claim?: QuestionWritingClaim; holdId?: string; skillIds: string[]; status: "start" }
  | { decision: RefusedUsage; status: "refused" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/**
 * Internal, for a goal's preparation: `userId` must come from the learner's own write. Decides
 * which claims the plan rests on still have no question to confirm them in the daily Review, in
 * the order the Review asks them, and claims what they cost before their tap questions are written. A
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

  const starts = await loadCourseStarts(goalId);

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

  const courseMissing = missing.filter((id) => starts.has(id));

  if (courseMissing.length > 0) {
    return { skillIds: courseMissing, status: "start" };
  }

  // Keyed by what it writes, so a retry or a second preparation of the same questions pays once.
  const admission = await claimQuestionWritingFor({
    goalId,
    questions: missing.length * LOW_GUESS_ANSWERS_TO_SKIP,
    targetId: getHashedUuid(`claim-questions:${goalId}:${missing.toSorted().join(",")}`),
    userId,
  });

  if (admission.status !== "allowed") {
    return admission;
  }

  const { claim, holdId } = admission;
  return { claim, holdId, skillIds: missing, status: "start" };
}
