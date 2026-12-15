import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { loadListeningSkillIds } from "../../exams/listening/listening-skills";
import { isNetScored } from "../../exams/scoring/mock-scoring";
import {
  type GoalPlan,
  getMistakeSkillIds,
  loadGoalPlan,
} from "../../learner/_utils/goal-skill-graph";
import { loadSkillsToConfirm } from "../../learner/_utils/load-skill-claims";
import { MINUTES_PER_REVIEW } from "../../learner/review-load";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getPracticePicks } from "../../library/exams/practice-picks";
import { getGoalField } from "../../library/items/item-field";
import { openVisibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { getDrillKind } from "../../mistakes/mistake-drills";
import { loadMistakeReplays } from "../../mistakes/mistake-replay";
import { type PathItem } from "../../plans/path/path-items";
import { loadClaimCapsules } from "../../sessions/_utils/claim-capsules";
import { loadExamStructure } from "../../sessions/_utils/exam-structure";
import { getReviewHorizon, loadReviewCapsules } from "../../sessions/_utils/load-review-capsules";
import { SESSION_ITEM_FORMATS } from "../../sessions/_utils/session-items";
import { toMinutes } from "../../sessions/block-minutes";
import { type BlockCapsule, type BlockPayload, toBlockPayload } from "../../sessions/block-payload";
import { QUESTION_CAP, takeWholeGroups } from "../../sessions/question-cap";
import { loadWordBoard } from "./load-word-board";

type Drill = BlockPayload["drills"][number];

/** A day's Review, as its block holds it once started. */
export type DailyReview = {
  capsules: BlockCapsule[];
  drills: Drill[];
  questions: number;
  wordBoard?: BlockPayload["wordBoard"];
};

type ReviewGroup = { capsule: BlockCapsule } | { drill: Drill };
type ReviewStructure = () => Promise<ExamStructure | null>;

type ReviewDay = {
  goal: Goal;
  items: readonly PathItem[];
  timeZone: string;
  /** The learner-local date, as a UTC-midnight label. */
  today: Date;
};

/**
 * The goal's open mistakes on a question from before today, oldest first, each as its drill. A
 * mistake is the goal's own when it was missed on one of its topics since the goal began and its
 * answer wasn't given in another goal, so a goal's Review never asks what was missed in another one.
 */
async function loadMistakeDrills({
  goal,
  skillIds,
  timeZone,
  today,
}: ReviewDay & { skillIds: readonly string[] }): Promise<Drill[]> {
  const mistakes = await prisma.mistake.findMany({
    orderBy: [{ missedAt: "asc" }, { id: "asc" }],

    where: {
      ...openVisibleMistakeWhere,
      NOT: { attempt: { studySession: { goalId: { not: goal.id } } } },
      item: { format: { in: [...SESSION_ITEM_FORMATS] } },
      missedAt: { gte: goal.createdAt, lt: getStartOfLocalDay({ localDate: today, timeZone }) },
      skillId: { in: [...skillIds] },
      userId: goal.userId,
    },
  });

  const replay = await loadMistakeReplays({ mistakes, userId: goal.userId });
  const asked = new Set<string>();

  return mistakes.flatMap(({ cause, id, itemId }) => {
    if (!itemId || !replay.get(id) || asked.has(itemId) || asked.size >= QUESTION_CAP) {
      return [];
    }

    asked.add(itemId);
    return [{ itemIds: [itemId], kind: getDrillKind(cause), lessonId: null, mistakeId: id }];
  });
}

/** What decides which of the goal's questions a Review may ask. */
type ReviewAudience = Pick<
  Parameters<typeof loadReviewCapsules>[0],
  "examBlueprintId" | "field" | "netScoring" | "picks" | "planLessons" | "userId"
> & { listeningSkillIds: ReadonlySet<string> };

async function loadReviewAudience({
  goal,
  items,
  readStructure,
}: ReviewDay & { readStructure?: ReviewStructure }): Promise<ReviewAudience> {
  const [structure, listeningSkillIds] = await Promise.all([
    readStructure ? readStructure() : loadExamStructure(goal),
    loadListeningSkillIds(goal.id),
  ]);

  return {
    examBlueprintId: goal.examBlueprintId,
    field: getGoalField(goal.details),
    listeningSkillIds,
    netScoring: isNetScored(structure),
    picks: getPracticePicks({ goal, structure }),
    planLessons: items.flatMap(({ lessonId, skillId, status, title }) =>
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
}: Pick<ReviewDay, "timeZone" | "today"> & {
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
  readStructure?: ReviewStructure;
};

async function loadReviewInputs(day: ReviewSources) {
  const loadDrills = async () => {
    const plan = await (day.readPlan ? day.readPlan() : loadGoalPlan(day.goal.id));
    const drills = await loadMistakeDrills({ ...day, skillIds: getMistakeSkillIds(plan.skills) });
    return { drills, plan };
  };

  const [{ drills, plan }, audience, claimSkillIds] = await Promise.all([
    loadDrills(),
    loadReviewAudience(day),
    day.readClaims
      ? day.readClaims()
      : loadSkillsToConfirm({ goalId: day.goal.id, userId: day.goal.userId }),
  ]);

  return { audience, claimSkillIds, drills, plan };
}

async function chooseReview(
  day: ReviewDay,
  { audience, claimSkillIds, drills, plan }: Awaited<ReturnType<typeof loadReviewInputs>>,
): Promise<DailyReview | null> {
  if (drills.length === QUESTION_CAP) {
    return { capsules: [], drills, questions: drills.length };
  }

  const drilled = new Set(drills.flatMap((drill) => drill.itemIds));

  const kept = plan.skills.filter((skill) => !skill.removed).map((skill) => skill.id);

  const [wordBoard, claims] = await Promise.all([
    loadWordBoard(day),
    loadClaimCapsules({
      ...audience,
      claimSkillIds,
      recordingReview: {
        skillIds: kept.filter((id) => audience.listeningSkillIds.has(id)),
        todayStart: getStartOfLocalDay({ localDate: day.today, timeZone: day.timeZone }),
      },
      reserved: drilled,
    }),
  ]);

  const claimed = new Set(claims.flatMap((capsule) => capsule.skillIds));

  const due = await loadDueCapsules({
    ...day,
    audience,
    reserved: new Set([...drilled, ...claims.flatMap((capsule) => capsule.itemIds)]),
    skillIds: kept.filter((id) => !claimed.has(id)),
  });

  const groups: ReviewGroup[] = [
    ...drills.map((drill) => ({ drill })),
    ...[...claims, ...due].map((capsule) => ({ capsule })),
  ];

  const taken = takeWholeGroups({
    cap: QUESTION_CAP - Number(Boolean(wordBoard)),
    groups: groups.map((group) =>
      ("drill" in group ? group.drill.itemIds : group.capsule.itemIds).map(() => group),
    ),
  }).flatMap(([group]) => (group ? [group] : []));

  const review = {
    capsules: taken.flatMap((group) => ("capsule" in group ? [group.capsule] : [])),
    drills: taken.flatMap((group) => ("drill" in group ? [group.drill] : [])),
  };

  if (wordBoard) {
    review.capsules.unshift({
      format: "matchPairs",
      itemIds: [wordBoard.id],
      key: "wordMeanings",
      lessonId: null,
      skillIds: [],
      title: wordBoard.question,
    });
  }

  const questions = countQuestions([...review.capsules, ...review.drills]);

  return questions > 0 ? { ...review, questions, ...(wordBoard && { wordBoard }) } : null;
}

/**
 * The goal's Review for its local day: mistakes from before today, a word board, then a question on each
 * claim the plan rests on that no answer has confirmed yet, then the skills due, ten questions at
 * most with every drill and capsule whole. Null when there's nothing to ask. What doesn't fit is
 * left where it was, for the notebook or a later day.
 */
export async function buildDailyReview(day: ReviewSources): Promise<DailyReview | null> {
  return chooseReview(day, await loadReviewInputs(day));
}

/**
 * Whether the goal has a Review for its local day, for a read that doesn't show its questions: true
 * when a mistake already makes one, so its questions aren't chosen; otherwise the Review itself.
 */
export async function findDailyReview(day: ReviewSources): Promise<DailyReview | true | null> {
  const inputs = await loadReviewInputs(day);
  return inputs.drills.length > 0 ? true : chooseReview(day, inputs);
}

export function getReviewMinutes(questions: number): number {
  return toMinutes(questions * MINUTES_PER_REVIEW);
}

export function toReviewPayload(review: DailyReview): BlockPayload {
  return toBlockPayload({
    capsules: review.capsules,
    daily: true,
    ...(review.wordBoard && { wordBoard: review.wordBoard }),
    drills: review.drills,
    skillIds: [...new Set(review.capsules.flatMap((capsule) => capsule.skillIds))],
  });
}
