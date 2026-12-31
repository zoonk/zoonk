import { type GoalKind } from "@zoonk/db";
import { getSkillArea, isPracticedByWriting } from "./graph-areas";
import { type PlanState } from "./plan-state";

/**
 * A plan with nothing to study but its exam's written test, such as one on the essay alone, gives
 * lessons on it and asks for answers all along: it's all the learner came for.
 */
export function teachOnlyWriting({
  goal,
  state,
}: {
  goal: { kind: GoalKind };
  state: PlanState;
}): PlanState {
  const { graph, settings } = state;

  const studied = graph.skills.filter(
    (skill) => !skill.extra && !settings.skippedAreas.includes(getSkillArea(skill)),
  );

  if (
    goal.kind !== "exam" ||
    studied.length === 0 ||
    !studied.every((skill) => isPracticedByWriting(skill))
  ) {
    return state;
  }

  return {
    ...state,
    graph: {
      ...graph,
      skills: graph.skills.map((skill) =>
        studied.includes(skill) ? { ...skill, asked: true } : skill,
      ),
    },
    settings: { ...settings, writtenCadence: "weekly" },
  };
}
