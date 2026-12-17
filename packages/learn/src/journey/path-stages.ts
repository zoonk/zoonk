import { type PlanPathFields } from "@zoonk/core/plans/plan-path-view-contract";

export type PathStageView = PlanPathFields["stages"][number];
export type PathChapterView = PathStageView["chapters"][number];

export type PathStageMark = "finished" | "started" | "untouched";

/**
 * A stage's mark says its own progress, so one the learner started stays marked after the plan's
 * place moves on, and the learner's place is marked before they've done a lesson there.
 */
export function getPathStageMark(
  stage: Pick<PathStageView, "lessonsDone" | "state">,
): PathStageMark {
  if (stage.state === "done") {
    return "finished";
  }

  return stage.state === "current" || stage.lessonsDone > 0 ? "started" : "untouched";
}
