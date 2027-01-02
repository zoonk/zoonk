import "server-only";
import { type Goal } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import {
  type ChallengeQuestionsRequest,
  type UpcomingChallengeQuestionsRequest,
} from "../checkpoints/challenge-questions";
import { FIGHT_QUESTIONS } from "../checkpoints/checkpoint-rules";
import { planReviewQuestions } from "../checkpoints/review-questions";
import { planStopQuestions } from "../checkpoints/stop-questions";
import { loadSkillsToConfirm } from "../learner/_utils/load-skill-claims";
import { findGoalFor } from "../learner/_utils/owned-goal";
import { loadQuestionBank } from "../library/items/load-question-bank";
import { getLearnerTier } from "../lookahead/learner-lookahead";
import { listReviewChecks, listUntaughtTopics } from "../plans/path/known-topics";
import { isReviewOff } from "../plans/path/study-choices";
import {
  getLatelySince,
  getReviewHorizon,
  loadReviewSkills,
} from "../sessions/_utils/load-review-capsules";
import { getPlanSkillIds } from "../sessions/_utils/review-skills";
import { findCurrentBlock } from "./_utils/current-block";
import { type PathFacts, loadPathFacts } from "./_utils/path-facts";
import { planStopBlock } from "./_utils/stop-blocks";
import { findStopTarget } from "./_utils/stop-target";
import { loadQuestionFacts } from "./_utils/topic-test";

type Asked = { request: ChallengeQuestionsRequest; targetId: string };

/** The questions the fight that follows the goal's current stage still needs, so its Start rarely waits. */
async function askForFight({
  facts,
  goal,
  now,
}: {
  facts: PathFacts;
  goal: Goal;
  now: Date;
}): Promise<Asked | null> {
  const current = findCurrentBlock(facts);
  const fight = current.kind === "lessons" ? current.stage.closer : null;

  if (fight?.kind !== "boss" || fight.status !== "todo") {
    return null;
  }

  const target = findStopTarget({ facts, stopKey: fight.key });

  const plan =
    target.kind === "path" && !target.active && target.item.id
      ? await planStopBlock({ facts, goal, now, target })
      : null;

  if (plan?.status !== "ready") {
    return null;
  }

  const targetId = fight.id ?? goal.id;
  const { skillIds } = plan.block.payload;

  return {
    request: await planStopQuestions({ goal, platform: null, skillIds, target: FIGHT_QUESTIONS }),
    targetId,
  };
}

/** The questions the learner's next Review is short of, so its ten are there before they reach it. */
async function askForReview({
  coming,
  facts,
  goal,
}: {
  /** How many questions the fight's writing adds on each skill. */
  coming: ReadonlyMap<string, number>;
  facts: PathFacts;
  goal: Goal;
}): Promise<Asked | null> {
  if (isReviewOff(facts)) {
    return null;
  }

  // The next local day's, when today's lessons can be asked about too.
  const horizon = getReviewHorizon({
    localDate: new Date(facts.today.getTime() + MS_PER_DAY),
    timeZone: facts.timeZone,
  });

  const claims = await loadSkillsToConfirm({ goalId: goal.id, userId: goal.userId });

  // A Review asks one question on a check and no more, and those are written apart.
  const apart = new Set([
    ...listReviewChecks({ claims, ...facts }),
    ...listUntaughtTopics({ goal, items: facts.items }),
  ]);

  const [skills, { picks }, bank] = await Promise.all([
    loadReviewSkills({
      horizon,
      skillIds: getPlanSkillIds(facts).filter((skillId) => !apart.has(skillId)),
      userId: goal.userId,
    }),
    loadQuestionFacts({ facts, goal }),
    loadQuestionBank({ goal, graph: facts.graph }),
  ]);

  const last = facts.items
    .filter((item) => item.kind === "lesson" && item.status === "done")
    .toSorted((a, b) => (a.completedAt?.getTime() ?? 0) - (b.completedAt?.getTime() ?? 0))
    .at(-1);

  const targetId = last?.id ?? goal.id;

  return {
    request: await planReviewQuestions({
      bank,
      coming,
      goal,
      picks,
      since: getLatelySince(horizon.todayStart),
      skillIds: skills.map(({ skillId }) => skillId),
    }),
    targetId,
  };
}

function toChallenges(asked: Asked | null, later: boolean) {
  return asked?.request.status === "start"
    ? [{ ...asked.request, later, planItemId: asked.targetId }]
    : [];
}

/**
 * Internal, for a goal's preparation: what its next fight and its coming Reviews still need written.
 * `userId` must come from the learner's own write. The run writing each claims it, and a guest asks for a
 * fight's on Start instead.
 */
export async function requestAheadQuestionsFor({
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

  if (!facts || (await getLearnerTier({ goalId: goal.id, userId })) === "guest") {
    return { status: "ready" };
  }

  const fight = await askForFight({ facts, goal, now });

  const fightWrites = fight?.request.status === "start" ? fight.request.writes : [];

  const coming = new Map(
    fightWrites.flatMap((write) =>
      write.skillIds.map((skillId) => [skillId, write.questionsPerSkill] as const),
    ),
  );

  const review = await askForReview({ coming, facts, goal });

  // The fight may be minutes away, and the Review these are for comes tomorrow.
  const challenges = [...toChallenges(fight, false), ...toChallenges(review, true)];

  return challenges.length > 0 ? { challenges, status: "start" } : { status: "ready" };
}
