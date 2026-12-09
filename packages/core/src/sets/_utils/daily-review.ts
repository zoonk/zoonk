import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { isNetScored } from "../../checkpoints/weekly-challenge-rules";
import { loadListeningSkillIds } from "../../exams/listening/listening-skills";
import { getMistakeSkillIds, loadGoalPlan } from "../../learner/_utils/goal-skill-graph";
import { getStartOfLocalDay } from "../../learner/_utils/local-time";
import { MINUTES_PER_REVIEW } from "../../learner/review-load";
import { getPracticePicks } from "../../library/exams/practice-picks";
import { getGoalField } from "../../library/items/item-field";
import { openVisibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { getDrillKind } from "../../mistakes/mistake-drills";
import { type PathItem } from "../../plans/path/path-items";
import { loadExamStructure } from "../../sessions/_utils/exam-structure";
import { getReviewHorizon, loadReviewCapsules } from "../../sessions/_utils/load-review-capsules";
import { SESSION_ITEM_FORMATS } from "../../sessions/_utils/session-items";
import { toMinutes } from "../../sessions/block-minutes";
import { type BlockCapsule, type BlockPayload, toBlockPayload } from "../../sessions/block-payload";
import { QUESTION_CAP, takeWholeGroups } from "../../sessions/question-cap";

type Drill = BlockPayload["drills"][number];

/** A day's Review, as its block holds it once started. */
export type DailyReview = { capsules: BlockCapsule[]; drills: Drill[]; questions: number };

type ReviewGroup = { capsule: BlockCapsule } | { drill: Drill };

type ReviewDay = {
  goal: Goal;
  items: readonly PathItem[];
  timeZone: string;
  /** The learner-local date, as a UTC-midnight label. */
  today: Date;
};

/**
 * The goal's open mistakes on a question from before today, oldest first, each as its drill. A
 * mistake is the goal's own when it was missed on one of its topics since the goal began, so a new
 * goal never opens on what the learner missed in another one.
 */
async function loadMistakeDrills({
  goal,
  skillIds,
  timeZone,
  today,
}: ReviewDay & { skillIds: readonly string[] }): Promise<Drill[]> {
  const mistakes = await prisma.mistake.findMany({
    orderBy: [{ missedAt: "asc" }, { id: "asc" }],
    select: { cause: true, id: true, itemId: true },
    take: QUESTION_CAP,
    where: {
      ...openVisibleMistakeWhere,
      item: { format: { in: [...SESSION_ITEM_FORMATS] } },
      missedAt: { gte: goal.createdAt, lt: getStartOfLocalDay({ localDate: today, timeZone }) },
      skillId: { in: [...skillIds] },
      userId: goal.userId,
    },
  });

  const asked = new Set<string>();

  return mistakes.flatMap(({ cause, id, itemId }) => {
    if (!itemId || asked.has(itemId)) {
      return [];
    }

    asked.add(itemId);
    return [{ itemIds: [itemId], kind: getDrillKind(cause), lessonId: null, mistakeId: id }];
  });
}

/** The most-forgotten skills due by the end of today, grouped into capsules. */
async function loadDueCapsules({
  goal,
  items,
  reserved,
  skillIds,
  timeZone,
  today,
}: ReviewDay & { reserved: ReadonlySet<string>; skillIds: readonly string[] }) {
  const [structure, listeningSkillIds] = await Promise.all([
    loadExamStructure(goal),
    loadListeningSkillIds(goal.id),
  ]);

  return loadReviewCapsules({
    cap: QUESTION_CAP,
    examBlueprintId: goal.examBlueprintId,
    field: getGoalField(goal.details),
    horizon: getReviewHorizon({ finalStretchStart: null, goal, localDate: today, timeZone }),
    listeningSkillIds,
    netScoring: isNetScored(structure),
    picks: getPracticePicks({ goal, structure }),
    planLessons: items.flatMap(({ lessonId, skillId, status, title }) =>
      lessonId ? [{ lessonId, skillId, status, titleSnapshot: title }] : [],
    ),
    reserved,
    skillIds,
    userId: goal.userId,
  });
}

/**
 * The goal's Review for its local day: mistakes from before today first, then the skills due, ten
 * questions at most with every drill and capsule whole. Null when nothing is due. What doesn't
 * fit is left where it was, for the notebook or a later day.
 */
export async function buildDailyReview(day: ReviewDay): Promise<DailyReview | null> {
  const plan = await loadGoalPlan(day.goal.id);
  const drills = await loadMistakeDrills({ ...day, skillIds: getMistakeSkillIds(plan.skills) });

  const capsules = await loadDueCapsules({
    ...day,
    reserved: new Set(drills.flatMap((drill) => drill.itemIds)),
    skillIds: plan.skills.map((skill) => skill.id),
  });

  const groups: ReviewGroup[] = [
    ...drills.map((drill) => ({ drill })),
    ...capsules.map((capsule) => ({ capsule })),
  ];

  const taken = takeWholeGroups({
    groups: groups.map((group) =>
      ("drill" in group ? group.drill.itemIds : group.capsule.itemIds).map(() => group),
    ),
  }).flatMap(([group]) => (group ? [group] : []));

  const review = {
    capsules: taken.flatMap((group) => ("capsule" in group ? [group.capsule] : [])),
    drills: taken.flatMap((group) => ("drill" in group ? [group.drill] : [])),
  };

  const questions = [...review.capsules, ...review.drills].reduce(
    (sum, group) => sum + group.itemIds.length,
    0,
  );

  return questions > 0 ? { ...review, questions } : null;
}

export function getReviewMinutes(questions: number): number {
  return toMinutes(questions * MINUTES_PER_REVIEW);
}

export function toReviewPayload(review: DailyReview): BlockPayload {
  return toBlockPayload({
    capsules: review.capsules,
    daily: true,
    drills: review.drills,
    skillIds: [...new Set(review.capsules.flatMap((capsule) => capsule.skillIds))],
  });
}
