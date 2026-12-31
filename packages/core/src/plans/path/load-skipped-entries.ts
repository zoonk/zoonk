import "server-only";
import { type Goal } from "@zoonk/db";
import { loadSkillPrerequisites } from "../../library/skills/skill-prerequisites";
import { listPassedBeforeStart } from "../_utils/passed-chapters";
import { loadChapterTitles } from "../_utils/plan-view";
import { type PathItem } from "./path-item";
import { type PlanState } from "./plan-state";
import { type SkippedEntry, listSkipped } from "./skipped-rows";

export async function loadSkippedEntries({
  goal,
  graph,
  items,
  settings,
}: Pick<PlanState, "graph" | "settings"> & {
  goal: Pick<Goal, "kind" | "primaryCourseId">;
  items: readonly PathItem[];
}): Promise<SkippedEntry[]> {
  if (goal.kind === "explain") {
    return [];
  }

  const chapterIds = [
    ...new Set(
      items.flatMap((item) =>
        item.chapterId && (item.status === "skipped" || item.status === "testedOut")
          ? [item.chapterId]
          : [],
      ),
    ),
  ];

  const [chapterTitles, passedBeforeStart, prerequisites] = await Promise.all([
    chapterIds.length > 0 ? loadChapterTitles(chapterIds) : new Map<string, string>(),
    listPassedBeforeStart({ goal, graph, items, settings }),
    settings.pastBasicsAreas.length > 0
      ? loadSkillPrerequisites(graph.skills.map((skill) => skill.skillId))
      : new Map<string, string[]>(),
  ]);

  return listSkipped({ chapterTitles, graph, items, passedBeforeStart, prerequisites, settings });
}
