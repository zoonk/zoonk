import { type PlanEditInput } from "@zoonk/ai/tasks/plans/plan-edit-intent";
import { getSkillArea, getWrittenTestAreas } from "../planner/graph-areas";
import { getWeekdayMinutes, toIsoDate } from "../planner/plan-calendar";
import { DAYS_PER_WEEK } from "../planner/plan-state";
import { keptWritingArea } from "../planner/plan-writing-scope";
import { type OpenDeepening, type PlanEditLesson } from "./deepen-request";
import { type PlanContext } from "./plan-context";

function getAreas(context: PlanContext): string[] {
  const { graph } = context.state;
  return [...new Set(graph.skills.map((skill) => getSkillArea({ graph, skill })))];
}

export function toPlanEditInput(
  context: PlanContext,
  lesson?: PlanEditLesson,
  open?: OpenDeepening,
): Omit<PlanEditInput, "memory" | "request"> & {
  analytics: { contentScope: "personal"; distinctId: string; goalId: string };
} {
  const { goal, state } = context;

  const calendar = {
    dailyMinutes: state.goal.dailyMinutes,
    weekdayMinutes: state.settings.weekdayMinutes,
  };

  const openSkill = state.graph.skills.find((skill) => skill.skillId === open?.operation.skillId);

  const openProposal = open &&
    openSkill && {
      area: getSkillArea({ graph: state.graph, skill: openSkill }),
      objective: open.operation.objective,
      ...(open.operation.payFrom && { payFrom: open.operation.payFrom }),
      status: open.status,
    };

  return {
    ...(lesson && {
      lesson: {
        area: lesson.area,
        finished: lesson.finished,
        skill: lesson.skill.name,
        stepTopic: lesson.stepTopic,
        title: lesson.anchor.title,
      },
    }),
    ...(openProposal && { openProposal }),
    analytics: { contentScope: "personal", distinctId: goal.userId, goalId: goal.id },
    areas: getAreas(context),
    dailyMinutes: state.goal.dailyMinutes,
    goalKind: goal.kind,
    language: goal.language,
    ...(state.goal.languageFocus && { languageFocus: state.goal.languageFocus }),
    skills: state.graph.skills.map((skill) => ({
      area: getSkillArea({ graph: state.graph, skill }),
      name: skill.name,
      skillId: skill.skillId,
    })),
    targetDate: state.goal.targetDate,
    today: toIsoDate(context.today),
    weekdayMinutes: Array.from({ length: DAYS_PER_WEEK }, (_, weekday) =>
      getWeekdayMinutes({ calendar, weekday }),
    ),
    writtenParts:
      goal.kind === "exam"
        ? [...getWrittenTestAreas(state.graph)].filter(keptWritingArea(state.settings.skippedAreas))
        : [],
  };
}
