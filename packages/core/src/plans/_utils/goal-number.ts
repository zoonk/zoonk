import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { findCurrentLevel } from "../../language/levels/plan-levels";
import { type SavedPlan, readSavedPlan } from "../../learner/facts/saved-plan";
import { createTaughtRows } from "../../library/_utils/shared-rows";
import { type CompletionStory } from "../../sessions/completion-story-contract";
import { readLevelItems } from "../../view-models/language/_utils/lesson-skills";
import { type GoalNumber, type LessonShare } from "../goal-number-contract";
import { type PathItem } from "../path/path-item";
import { isPathLesson } from "../path/path-stages";
import { countLessonProgress } from "./work-progress";

type CountedItem = Pick<PathItem, "kind" | "lessons" | "status">;

export function measureLessons(items: readonly CountedItem[]): LessonShare {
  const lessons = items.filter((item) => isPathLesson(item));
  const { known, studied, total } = countLessonProgress(lessons);
  const done = known + studied;

  return { done, total, value: total > 0 ? done / total : 0 };
}

type LevelRow = CountedItem & Pick<PathItem, "chapterId" | "lessonId" | "skillId">;

async function readCurrentLevel<Item extends LevelRow>({
  goal,
  items,
}: {
  goal: Pick<Goal, "id" | "userId">;
  items: readonly Item[];
}) {
  const plan = await readSavedPlan(goal.userId, goal.id);
  return plan ? findCurrentLevel(await readLevelItems({ items, plan })) : null;
}

/**
 * GET-only, after ownership authorization. An exam counts its lessons too: its preparation can fall
 * and never reaches 100% by studying, so it's a reading of its own.
 */
export async function readGoalNumber({
  goal,
  items,
}: {
  goal: Pick<Goal, "id" | "kind" | "userId">;
  items: readonly LevelRow[];
}): Promise<GoalNumber> {
  const current = goal.kind === "language" ? await readCurrentLevel({ goal, items }) : null;

  return { ...measureLessons(current?.items ?? items), level: current?.level ?? null };
}

type StoryStage = NonNullable<
  Extract<CompletionStory["beats"][number], { kind: "block" }>["stage"]
>;

/** For the write that finished `item`, the last lesson of `lessons`: what that stage added to its goal. */
export async function measureStageGain({
  client,
  goal,
  item,
  lessons,
  plan,
}: {
  client: TransactionClient;
  goal: Pick<Goal, "displayName" | "kind">;
  item: PathItem;
  lessons: readonly PathItem[];
  plan: Pick<SavedPlan, "graph" | "settings"> & { items: readonly PathItem[] };
}): Promise<StoryStage["goal"]> {
  const { items } = plan;

  const levels =
    goal.kind === "language"
      ? await readLevelItems({ items, plan, rows: createTaughtRows(client) })
      : [];

  const own = levels.find((entry) => entry.items.includes(item));
  const counted = own?.items ?? items;
  const { done, total, value } = measureLessons(counted);
  const { studied } = countLessonProgress(lessons.filter((lesson) => counted.includes(lesson)));

  return {
    after: value,
    before: total > 0 ? (done - studied) / total : 0,
    displayName: goal.displayName,
    kind: goal.kind,
    level: own?.level ?? null,
  };
}
