import "server-only";
import { type UpcomingChallengeQuestionsRequest } from "../checkpoints/challenge-questions";
import { CHECKPOINT_QUESTIONS, WEEKLY_TRICKSTER_QUESTIONS } from "../checkpoints/checkpoint-rules";
import { requestStopQuestions } from "../checkpoints/stop-questions";
import { findGoalFor } from "../learner/_utils/owned-goal";
import { getLearnerTier } from "../lookahead/learner-lookahead";
import { loadSetFacts } from "./_utils/set-facts";
import { planStopBlock } from "./_utils/stop-blocks";

/**
 * Internal, for a goal's preparation: the questions the fight that closes the goal's open set
 * still needs, so its Start rarely waits for them. `userId` must come from the learner's own
 * write. The fight claims AI help once, and a guest asks for the writing on Start instead.
 */
export async function requestSetQuestionsFor({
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
  const facts = goal.status === "active" ? await loadSetFacts({ goal, now }) : null;
  const set = facts?.openSet;

  const stop = set?.stops.find(
    (saved) =>
      (saved.kind === "trickster" || saved.kind === "phaseEvent") &&
      saved.status === "todo" &&
      !saved.blockId,
  );

  if (!facts || !set || !stop || (await getLearnerTier(userId)) === "guest") {
    return { status: "ready" };
  }

  const plan = await planStopBlock({
    facts,
    goal,
    now,
    set,
    stop: { ...stop, title: stop.titleSnapshot },
  });

  const targetId = stop.planItemId ?? set.id;

  const request =
    plan.status === "ready"
      ? await requestStopQuestions({
          goal,
          platform: null,
          skillIds: plan.block.payload.skillIds,
          target: stop.kind === "trickster" ? WEEKLY_TRICKSTER_QUESTIONS : CHECKPOINT_QUESTIONS,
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
