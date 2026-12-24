import "server-only";
import { type UpcomingChallengeQuestionsRequest } from "../checkpoints/challenge-questions";
import { FIGHT_QUESTIONS } from "../checkpoints/checkpoint-rules";
import { requestStopQuestions } from "../checkpoints/stop-questions";
import { findGoalFor } from "../learner/_utils/owned-goal";
import { getLearnerTier } from "../lookahead/learner-lookahead";
import { findCurrentBlock } from "./_utils/current-block";
import { loadPathFacts } from "./_utils/path-facts";
import { planStopBlock } from "./_utils/stop-blocks";
import { findStopTarget } from "./_utils/stop-target";

/**
 * Internal, for a goal's preparation: the questions the fight that closes the goal's current block
 * still needs, so its Start rarely waits for them. `userId` must come from the learner's own
 * write. The fight claims AI help once, and a guest asks for the writing on Start instead.
 */
export async function requestFightQuestionsFor({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Promise<UpcomingChallengeQuestionsRequest> {
  const owned = await findGoalFor({ goalId, userId });

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal } = owned;
  const now = new Date();
  const facts = goal.status === "active" ? await loadPathFacts({ goal, now }) : null;
  const current = facts && findCurrentBlock(facts);
  const fight = current?.kind === "lessons" ? current.block.closer : null;

  if (
    !facts ||
    fight?.kind !== "boss" ||
    fight.status !== "todo" ||
    (await getLearnerTier({ goalId: goal.id, userId })) === "guest"
  ) {
    return { status: "ready" };
  }

  const target = findStopTarget({ facts, stopKey: fight.key });

  const plan =
    target.kind === "path" && !target.active && target.item.id
      ? await planStopBlock({ facts, goal, now, target })
      : null;

  const targetId = fight.id ?? goal.id;

  const request =
    plan?.status === "ready"
      ? await requestStopQuestions({
          goal,
          platform: null,
          skillIds: plan.block.payload.skillIds,
          target: FIGHT_QUESTIONS,
          targetId,
        })
      : null;

  return request
    ? {
        analytics: request.analytics,
        challenges: [
          { key: request.key, later: false, planItemId: targetId, writes: request.writes },
        ],
        quickFormat: request.quickFormat,
        status: "start",
      }
    : { status: "ready" };
}
