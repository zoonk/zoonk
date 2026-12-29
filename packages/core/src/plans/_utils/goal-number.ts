import "server-only";
import { type Goal } from "@zoonk/db";
import { findCurrentLevel } from "../../language/levels/plan-levels";
import { readSavedPlan } from "../../learner/facts/saved-plan";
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
