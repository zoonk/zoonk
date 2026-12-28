import "server-only";
import { type Goal } from "@zoonk/db";
import {
  type ChallengeQuestionsRequest,
  type UpcomingChallengeQuestionsRequest,
} from "../checkpoints/challenge-questions";
import { FIGHT_QUESTIONS } from "../checkpoints/checkpoint-rules";
import { planReviewQuestions, planStopQuestions } from "../checkpoints/stop-questions";
import { findGoalFor } from "../learner/_utils/owned-goal";
import { loadQuestionBank } from "../library/items/load-question-bank";
import { getLearnerTier } from "../lookahead/learner-lookahead";
import { isReviewOff } from "../plans/path/study-choices";
import { getPlanSkillIds } from "../sessions/_utils/review-skills";
import { findCurrentBlock } from "./_utils/current-block";
import { loadLessonSkillIds } from "./_utils/lesson-skills";
import { type PathFacts, loadPathFacts } from "./_utils/path-facts";
import { planStopBlock } from "./_utils/stop-blocks";
import { findStopTarget } from "./_utils/stop-target";
import { loadQuestionFacts } from "./_utils/topic-test";

type Asked = { request: ChallengeQuestionsRequest; targetId: string };

/** The questions the fight that closes the goal's current block still needs, so its Start rarely waits. */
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
  const fight = current.kind === "lessons" ? current.block.closer : null;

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
    request: await planStopQuestions({
      goal,
      platform: null,
      skillIds,
      target: FIGHT_QUESTIONS,
      targetId,
    }),
    targetId,
  };
}

/** The latest lessons a preparation looks at: more than anyone finishes between two of them. */
const STUDIED_LESSONS = 8;

/** The questions the coming days' Review needs on the lessons the learner studied last. */
async function askForReview({
  asked,
  facts,
  goal,
}: {
  /** The skills the fight's writing already covers. */
  asked: ReadonlySet<string>;
  facts: PathFacts;
  goal: Goal;
}): Promise<Asked | null> {
  const studied = facts.items
    .filter((item) => item.kind === "lesson" && item.status === "done" && item.lessonId)
    .toSorted((a, b) => (a.completedAt?.getTime() ?? 0) - (b.completedAt?.getTime() ?? 0))
    .slice(-STUDIED_LESSONS);

  const targetId = studied.at(-1)?.id;

  if (!targetId || isReviewOff(facts)) {
    return null;
  }

  const reviewed = new Set(getPlanSkillIds(facts));

  const [taught, { picks }, bank] = await Promise.all([
    loadLessonSkillIds(studied.flatMap(({ lessonId }) => lessonId ?? [])),
    loadQuestionFacts({ facts, goal }),
    loadQuestionBank({ goal, graph: facts.graph }),
  ]);

  const skillIds = taught.filter((skillId) => reviewed.has(skillId) && !asked.has(skillId));

  return {
    request: await planReviewQuestions({ bank, goal, picks, skillIds, targetId }),
    targetId,
  };
}

/**
 * Internal, for a goal's preparation: what its next fight and its coming Reviews still need written.
 * `userId` must come from the learner's own write. Each claims AI help once, and a guest asks for a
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

  if (!facts || (await getLearnerTier(userId)) === "guest") {
    return { status: "ready" };
  }

  const fight = await askForFight({ facts, goal, now });

  const fightSkillIds =
    fight?.request.status === "start"
      ? fight.request.writes.flatMap((write) => write.skillIds)
      : [];

  const review = await askForReview({ asked: new Set(fightSkillIds), facts, goal });

  const challenges = [fight, review].flatMap((one) =>
    one?.request.status === "start"
      ? [{ ...one.request, later: false, planItemId: one.targetId }]
      : [],
  );

  return challenges.length > 0 ? { challenges, status: "start" } : { status: "ready" };
}
