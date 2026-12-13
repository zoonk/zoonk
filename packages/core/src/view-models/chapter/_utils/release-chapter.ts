import "server-only";
import { type Goal } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getCourseCacheTag } from "../../../cache/tags";
import { type SavedPlan } from "../../../learner/facts/saved-plan";
import { countSkillStates } from "../../../learner/mastery-state";
import { findReleaseChapter } from "../../../library/products/learner-releases";
import { canChooseChapterLessons } from "../../../plans/_utils/chapter-selection";
import { parsePlanGraph } from "../../../plans/path/plan-state";

export async function releaseChapterLocation({
  chapterId,
  goal,
  saved,
}: {
  chapterId: string;
  goal: Goal;
  saved: SavedPlan | null;
}) {
  if (
    !saved ||
    !canChooseChapterLessons({ goal, inputsKey: saved.inputsKey, items: saved.items })
  ) {
    return null;
  }

  const chapter = await findReleaseChapter({ chapterId, goal, graph: parsePlanGraph(saved.graph) });

  if (!chapter) {
    return null;
  }

  cacheTag(getCourseCacheTag(chapter.courseId));

  return {
    counts: countSkillStates([]),
    nextChapterId: null,
    nodes: [],
    position: chapter.position,
    skills: [],
    state: "upcoming" as const,
  };
}
