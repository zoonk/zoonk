import "server-only";
import { loadListeningSkillIds } from "../exams/listening/listening-skills";
import { loadSkillsToConfirm } from "../learner/_utils/load-skill-claims";
import { findGoalFor } from "../learner/_utils/owned-goal";
import { pickPlacementItemSkills } from "./placement-item-skills";

const MAX_TOPICS_PER_RUN = 6;

/** On start, the caller must claim `questions` and write each skillId's missing low-guess tap questions. */
export type ClaimQuestionsRequest =
  | { status: "ready" }
  | { questions: number; skillIds: string[]; status: "start" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/**
 * Internal, for a goal's preparation: `userId` must come from the learner's own write. Decides
 * which claims the plan rests on still have no question to confirm them in the daily Review, in
 * the order the Review asks them. A listening skill is confirmed by a recording, which the goal's listening preparation writes.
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

  const { skills } = await pickPlacementItemSkills({
    exceptAnswered: true,
    formats: ["tap"],
    goalId,
    skillIds: toConfirm,
  });

  const missing = skills.slice(0, MAX_TOPICS_PER_RUN);

  if (missing.length === 0) {
    return { status: "ready" };
  }

  return {
    questions: missing.reduce((total, skill) => total + skill.tapsNeeded, 0),
    skillIds: missing.map((skill) => skill.id),
    status: "start",
  };
}
