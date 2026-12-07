import "server-only";
import { type PlanEditInput } from "@zoonk/ai/tasks/plans/plan-edit-intent";
import { prisma } from "@zoonk/db";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { examStructureSchema } from "../../library/exams/blueprint-contract";
import { getSkillArea, getWrittenTestAreas } from "../planner/graph-areas";
import { getWeekdayMinutes, toIsoDate } from "../planner/plan-calendar";
import { keptWritingArea } from "../planner/plan-writing-scope";
import { listSkillHeadings } from "../planner/skill-headings";
import { type OpenDeepening, type PlanEditLesson } from "./deepen-request";
import { type PlanContext } from "./plan-context";

function getAreas(context: PlanContext): string[] {
  const { graph } = context.state;
  return [...new Set(graph.skills.map((skill) => getSkillArea({ graph, skill })))];
}

/** So "more history" can name the skills of its heading in an area that also holds geography. */
export async function loadSkillHeadings(context: PlanContext): Promise<Map<string, string>> {
  const { examBlueprintId, kind } = context.goal;

  const blueprint =
    kind === "exam" && examBlueprintId
      ? await prisma.examBlueprint.findUnique({
          select: { structure: true },
          where: { id: examBlueprintId },
        })
      : null;

  return listSkillHeadings({
    graph: context.state.graph,
    structure: examStructureSchema.safeParse(blueprint?.structure).data ?? null,
  });
}

export function toPlanEditInput({
  context,
  headings = new Map(),
  lesson,
  open,
}: {
  context: PlanContext;
  headings?: ReadonlyMap<string, string>;
  lesson?: PlanEditLesson;
  open?: OpenDeepening;
}): Omit<PlanEditInput, "memory" | "request"> & {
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
    skills: state.graph.skills.map((skill) => {
      const subject = headings.get(skill.skillId);

      return {
        area: getSkillArea({ graph: state.graph, skill }),
        name: skill.name,
        skillId: skill.skillId,
        ...(subject && { subject }),
      };
    }),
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
