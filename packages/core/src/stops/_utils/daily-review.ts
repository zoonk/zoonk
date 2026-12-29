import "server-only";
import { isNetScored } from "../../exams/scoring/mock-scoring";
import { type ReturningLine } from "../../language/words/pick-returning-lines";
import { type GoalPlan, loadGoalPlan } from "../../learner/_utils/goal-skill-graph";
import { loadSkillsToConfirm } from "../../learner/_utils/load-skill-claims";
import { MINUTES_PER_REVIEW } from "../../learner/review-load";
import { getGoalField } from "../../library/items/item-field";
import { loadQuestionBank } from "../../library/items/load-question-bank";
import { type BuiltPlaySet } from "../../playing/build-play-set";
import { loadClaimCapsules } from "../../sessions/_utils/claim-capsules";
import {
  getReviewHorizon,
  loadReviewCapsules,
  loadReviewSkills,
} from "../../sessions/_utils/load-review-capsules";
import { OWN_WORDS_KEY } from "../../sessions/_utils/word-board";
import { toMinutes } from "../../sessions/block-minutes";
import {
  type BlockCapsule,
  type BlockPayload,
  type LessonQuestion,
  type WordBoard,
  toBlockPayload,
} from "../../sessions/block-payload";
import { QUESTION_CAP, takeWholeGroups } from "../../sessions/question-cap";
import { loadLanguageReview } from "./language-review";
import { loadWordBoard } from "./load-word-board";
import { type PathFacts } from "./path-facts";
import { getPlanInstrument } from "./plan-instrument";
import { buildPlayReview, toPlayPayload } from "./play-sets";
import { pickReviewLines } from "./review-screens";
import { loadQuestionFacts } from "./topic-test";

/** A day's Review, as its block holds it once started. */
export type DailyReview = {
  capsules: BlockCapsule[];
  /** A language Review's questions from the learner's own lessons. */
  lessonQuestions?: LessonQuestion[];
  /** The lines whose screens take its questions' places, one each. */
  lines?: ReturningLine[];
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

/**
 * A language's Review is ten of its lessons' own screens, which bring back the learner's words. It
 * also holds ten questions, a word board and the same lessons' lines as choices, for the apps that
 * can't show a screen in a question's place.
 */
async function chooseLanguageReview({
  facts,
  goal,
  readPlan,
}: ReviewSources): Promise<DailyReview | null> {
  const lines = await pickReviewLines({ count: QUESTION_CAP, facts, goal });

  if (lines.length < QUESTION_CAP) {
    return null;
  }

  const [plan, wordBoard] = await Promise.all([
    readPlan ? readPlan() : loadGoalPlan(goal.id),
    loadWordBoard({ ...facts, goal }),
  ]);

  const skills = await loadReviewSkills({
    horizon: getReviewHorizon({ localDate: facts.today, timeZone: facts.timeZone }),
    skillIds: plan.skills.filter((skill) => !skill.removed).map((skill) => skill.id),
    userId: goal.userId,
  });

  const lessonQuestions = await loadLanguageReview({
    count: QUESTION_CAP - Number(Boolean(wordBoard)),
    exceptWordIds: new Set(wordBoard?.pairs.map((pair) => pair.wordId)),
    facts,
    goal,
    reviewed: skills.map((skill) => skill.skillId),
  });

  const capsules = wordBoard ? [toBoardCapsule(wordBoard)] : [];

  return {
    capsules,
    lessonQuestions,
    lines,
    questions: capsules.length + lessonQuestions.length,
    ...(wordBoard && { wordBoard }),
  };
}

function toBoardCapsule(wordBoard: WordBoard): BlockCapsule {
  return {
    format: "matchPairs",
    itemIds: [wordBoard.id],
    key: OWN_WORDS_KEY,
    lessonId: null,
    skillIds: [],
    title: wordBoard.question,
  };
}

async function chooseReview(
  { facts, goal }: ReviewDay,
  { audience, claimSkillIds, plan }: Awaited<ReturnType<typeof loadReviewInputs>>,
): Promise<DailyReview | null> {
  const kept = plan.skills.filter((skill) => !skill.removed).map((skill) => skill.id);
  const horizon = getReviewHorizon({ localDate: facts.today, timeZone: facts.timeZone });

  const found = await loadClaimCapsules({
    ...audience,
    claimSkillIds,
    recordingReview: {
      skillIds: kept.filter((id) => audience.listeningSkillIds.has(id)),
      todayStart: horizon.todayStart,
    },
  });

  const claims = takeWholeGroups({
    cap: QUESTION_CAP,
    groups: found.map((capsule) => capsule.itemIds.map(() => capsule)),
  }).flatMap(([capsule]) => (capsule ? [capsule] : []));

  const claimed = new Set(found.flatMap((capsule) => capsule.skillIds));
  const skillIds = kept.filter((id) => !claimed.has(id));
  const skills = await loadReviewSkills({ horizon, skillIds, userId: goal.userId });

  if (claims.length === 0 && !skills.some((skill) => skill.due)) {
    return null;
  }

  const claimItemIds = claims.flatMap((capsule) => capsule.itemIds);

  const asked = await loadReviewCapsules({
    ...audience,
    cap: QUESTION_CAP - claimItemIds.length,
    horizon,
    reserved: new Set(claimItemIds),
    reviewed: skills.map((skill) => skill.skillId),
    skillIds,
  });

  const capsules = [...claims, ...asked];
  const questions = capsules.reduce((sum, capsule) => sum + capsule.itemIds.length, 0);
  return { capsules, questions };
}

/** Recordings are asked whole, so a plan that only listens can't always make ten. */
function onlyListens({ audience, plan }: Awaited<ReturnType<typeof loadReviewInputs>>): boolean {
  return plan.skills.every((skill) => skill.removed || audience.listeningSkillIds.has(skill.id));
}

/**
 * The goal's Review for its local day, always ten questions: one on each claim the plan rests on
 * that no answer has confirmed yet, then the skills due and the ones nearest to it. Null when nothing is due, or while its questions aren't all written: it comes once they
 * are, so a learner never waits for one or gets a short one.
 */
export async function buildDailyReview(day: ReviewSources): Promise<DailyReview | null> {
  const instrument = getPlanInstrument(day.facts);

  if (instrument) {
    const play = await buildPlayReview({ ...day, instrument });
    return play && { capsules: [], play, questions: null };
  }

  if (day.goal.kind === "language") {
    const review = await chooseLanguageReview(day);
    return review?.questions === QUESTION_CAP ? review : null;
  }

  const inputs = await loadReviewInputs(day);
  const review = await chooseReview(day, inputs);
  const full = review?.questions === QUESTION_CAP || (review?.questions && onlyListens(inputs));

  return full ? review : null;
}

export function getReviewMinutes({ play, questions }: DailyReview): number {
  return play?.minutes ?? toMinutes((questions ?? 0) * MINUTES_PER_REVIEW);
}

/** Without the screens that take its questions' places, which are loaded only as it starts. */
export function toReviewPayload(review: DailyReview): BlockPayload {
  if (review.play) {
    return { ...toPlayPayload(review.play), daily: true };
  }

  const lessonQuestions = review.lessonQuestions ?? [];

  return toBlockPayload({
    capsules: review.capsules,
    daily: true,
    itemIds: lessonQuestions.map(({ id }) => id),
    ...(lessonQuestions.length > 0 && { lessonQuestions }),
    ...(review.wordBoard && { wordBoard: review.wordBoard }),
    skillIds: [
      ...new Set([
        ...review.capsules.flatMap((capsule) => capsule.skillIds),
        ...lessonQuestions.map(({ skillId }) => skillId),
      ]),
    ],
  });
}
