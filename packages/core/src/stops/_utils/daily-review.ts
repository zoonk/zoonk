import "server-only";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { isNetScored } from "../../exams/scoring/mock-scoring";
import { type GoalPlan, loadGoalPlan } from "../../learner/_utils/goal-skill-graph";
import { loadSkillsToConfirm } from "../../learner/_utils/load-skill-claims";
import { MINUTES_PER_REVIEW } from "../../learner/review-load";
import { getGoalField } from "../../library/items/item-field";
import { loadQuestionBank } from "../../library/items/load-question-bank";
import { type BuiltPlaySet } from "../../playing/build-play-set";
import { loadClaimCapsules } from "../../sessions/_utils/claim-capsules";
import { getReviewHorizon, loadReviewCapsules } from "../../sessions/_utils/load-review-capsules";
import { OWN_WORDS_KEY } from "../../sessions/_utils/word-board";
import { toMinutes } from "../../sessions/block-minutes";
import { type BlockCapsule, type BlockPayload, toBlockPayload } from "../../sessions/block-payload";
import { QUESTION_CAP, takeWholeGroups } from "../../sessions/question-cap";
import { loadQuestionFacts } from "./block-practice";
import { loadWordBoard } from "./load-word-board";
import { type PathFacts } from "./path-facts";
import { getPlanInstrument } from "./plan-instrument";
import { buildPlayReview, toPlayPayload } from "./play-sets";

/** A day's Review, as its block holds it once started. */
export type DailyReview = {
  capsules: BlockCapsule[];
  /** An instrument's Review is a set to play, which asks no questions. */
  play?: BuiltPlaySet;
  questions: number | null;
  wordBoard?: BlockPayload["wordBoard"];
};

type ReviewDay = Omit<Parameters<typeof loadQuestionFacts>[0], "facts"> & { facts: PathFacts };

/** What decides which of the goal's questions a Review may ask. */
type ReviewAudience = Pick<
  Parameters<typeof loadReviewCapsules>[0],
  "bank" | "examBlueprintId" | "field" | "netScoring" | "picks" | "planLessons" | "userId"
> & { listeningSkillIds: ReadonlySet<string> };

async function loadReviewAudience(day: ReviewDay): Promise<ReviewAudience> {
  const { goal, facts } = day;

  const [{ structure, listeningSkillIds, picks }, bank] = await Promise.all([
    loadQuestionFacts(day),
    loadQuestionBank({ goal, graph: facts.graph }),
  ]);

  return {
    bank,
    examBlueprintId: goal.examBlueprintId,
    field: getGoalField(goal.details),
    listeningSkillIds,
    netScoring: isNetScored(structure),
    picks,
    planLessons: facts.items.flatMap(({ lessonId, skillId, status, title }) =>
      lessonId ? [{ lessonId, skillId, status, titleSnapshot: title }] : [],
    ),
    userId: goal.userId,
  };
}

/** The most-forgotten skills due by the end of today, grouped into capsules. */
function loadDueCapsules({
  audience,
  reserved,
  skillIds,
  timeZone,
  today,
}: Pick<ReviewDay["facts"], "timeZone" | "today"> & {
  audience: ReviewAudience;
  reserved: ReadonlySet<string>;
  skillIds: readonly string[];
}) {
  return loadReviewCapsules({
    ...audience,
    cap: QUESTION_CAP,
    horizon: getReviewHorizon({ localDate: today, timeZone }),
    reserved,
    skillIds,
  });
}

function countQuestions(groups: readonly { itemIds: readonly string[] }[]): number {
  return groups.reduce((sum, group) => sum + group.itemIds.length, 0);
}

type ReviewSources = ReviewDay & {
  readClaims?: () => Promise<string[]>;
  readPlan?: () => Promise<GoalPlan>;
};

async function loadReviewInputs(day: ReviewSources) {
  const [plan, audience, claimSkillIds] = await Promise.all([
    day.readPlan ? day.readPlan() : loadGoalPlan(day.goal.id),
    loadReviewAudience(day),
    day.readClaims
      ? day.readClaims()
      : loadSkillsToConfirm({ goalId: day.goal.id, userId: day.goal.userId }),
  ]);

  return { audience, claimSkillIds, plan };
}

async function chooseReview(
  day: ReviewDay,
  { audience, claimSkillIds, plan }: Awaited<ReturnType<typeof loadReviewInputs>>,
): Promise<DailyReview | null> {
  const kept = plan.skills.filter((skill) => !skill.removed).map((skill) => skill.id);

  const [wordBoard, claims] = await Promise.all([
    loadWordBoard({ ...day.facts, goal: day.goal }),
    loadClaimCapsules({
      ...audience,
      claimSkillIds,
      recordingReview: {
        skillIds: kept.filter((id) => audience.listeningSkillIds.has(id)),
        todayStart: getStartOfLocalDay({
          localDate: day.facts.today,
          timeZone: day.facts.timeZone,
        }),
      },
    }),
  ]);

  const claimed = new Set(claims.flatMap((capsule) => capsule.skillIds));

  const due = await loadDueCapsules({
    ...day.facts,
    audience,
    reserved: new Set(claims.flatMap((capsule) => capsule.itemIds)),
    skillIds: kept.filter((id) => !claimed.has(id)),
  });

  const capsules = takeWholeGroups({
    cap: QUESTION_CAP - Number(Boolean(wordBoard)),
    groups: [...claims, ...due].map((capsule) => capsule.itemIds.map(() => capsule)),
  }).flatMap(([capsule]) => (capsule ? [capsule] : []));

  if (wordBoard) {
    capsules.unshift({
      format: "matchPairs",
      itemIds: [wordBoard.id],
      key: OWN_WORDS_KEY,
      lessonId: null,
      skillIds: [],
      title: wordBoard.question,
    });
  }

  const questions = countQuestions(capsules);

  return questions > 0 ? { capsules, questions, ...(wordBoard && { wordBoard }) } : null;
}

/**
 * The goal's Review for its local day: a word board, then a question on each claim the plan rests
 * on that no answer has confirmed yet, then the skills due, ten questions at most with every capsule
 * whole. Null when there's nothing to ask. What doesn't fit is
 * left where it was, for the notebook or a later day.
 */
export async function buildDailyReview(day: ReviewSources): Promise<DailyReview | null> {
  const instrument = getPlanInstrument(day.facts);

  if (instrument) {
    const play = await buildPlayReview({ ...day, instrument });
    return play && { capsules: [], play, questions: null };
  }

  return chooseReview(day, await loadReviewInputs(day));
}

export function getReviewMinutes({ play, questions }: DailyReview): number {
  return play?.minutes ?? toMinutes((questions ?? 0) * MINUTES_PER_REVIEW);
}

export function toReviewPayload(review: DailyReview): BlockPayload {
  if (review.play) {
    return { ...toPlayPayload(review.play), daily: true };
  }

  return toBlockPayload({
    capsules: review.capsules,
    daily: true,
    ...(review.wordBoard && { wordBoard: review.wordBoard }),
    skillIds: [...new Set(review.capsules.flatMap((capsule) => capsule.skillIds))],
  });
}
