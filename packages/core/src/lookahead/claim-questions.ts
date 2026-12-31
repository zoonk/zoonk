import "server-only";
import { db } from "@zoonk/db";
import { loadListeningSkillIds } from "../exams/listening/listening-skills";
import { loadSkillsToConfirm } from "../learner/_utils/load-skill-claims";
import { findGoalFor } from "../learner/_utils/owned-goal";
import { listReviewChecks } from "../plans/path/known-topics";
import { parsePlanSettings } from "../plans/path/plan-state";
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
 * which of the daily Review's checks still have no question to ask, in the order the Review asks
 * them. A listening skill is checked by a recording, which the goal's listening preparation writes.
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

  const [claims, plan, listening] = await Promise.all([
    loadSkillsToConfirm({ goalId, userId }),
    db.query.plans.findFirst({
      columns: { settings: true },
      where: { goalId },
      with: { items: { columns: { kind: true, skillId: true, status: true } } },
    }),
    loadListeningSkillIds(goalId),
  ]);

  const checks = listReviewChecks({
    claims,
    items: plan?.items ?? [],
    settings: parsePlanSettings(plan?.settings),
  });

  const toAsk = checks.filter((skillId) => !listening.has(skillId));

  if (toAsk.length === 0) {
    return { status: "ready" };
  }

  const { skills } = await pickPlacementItemSkills({
    exceptAnswered: true,
    formats: ["tap"],
    goalId,
    skillIds: toAsk,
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
