import "server-only";
import { type PlanEditInput } from "@zoonk/ai/tasks/plans/plan-edit-intent";
import {
  loadLearnerBlueprint,
  readLearnerExamStructure,
} from "../../library/exams/words/learner-exam";
import { getAreasOf, getSkillArea, getWrittenTestAreas } from "../path/graph-areas";
import { toIsoDate } from "../path/plan-date";
import { keptWritingArea } from "../path/plan-writing-scope";
import { listSkillHeadings } from "../path/skill-headings";
import { listWrittenOnlyAreas, withoutWrittenPractice } from "../path/written-practice";
import { type OpenDeepening, type PlanEditLesson } from "./deepen-request";
import { type PlanContext } from "./plan-context";

function getAreas(context: PlanContext): string[] {
  const { graph } = context.state;
  return [...new Set(graph.skills.map((skill) => getSkillArea(skill)))];
}

/** What an exam asks in writing: a test of its own, such as the essay, or subjects lessons teach too. */
function listWrittenParts({ goal, state: { graph, settings } }: PlanContext): string[] {
  const subjects = getAreasOf({ graph, skillIds: new Set(settings.writtenSkillIds) });

  return goal.kind === "exam"
    ? [...new Set([...getWrittenTestAreas(graph), ...subjects])].filter(
        keptWritingArea(settings.skippedAreas),
      )
    : [];
}

/** So "more history" can name the skills of its heading in an area that also holds geography. */
export async function loadSkillHeadings(context: PlanContext): Promise<Map<string, string>> {
  const { examBlueprintId, kind, language } = context.goal;

  const blueprint =
    kind === "exam" ? await loadLearnerBlueprint({ examBlueprintId, language }) : null;

  return listSkillHeadings({
    graph: context.state.graph,
    structure: readLearnerExamStructure(blueprint),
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

  const openSkill = state.graph.skills.find((skill) => skill.skillId === open?.operation.skillId);

  const openProposal = open &&
    openSkill && {
      area: getSkillArea(openSkill),
      objective: open.operation.objective,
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
    goalKind: goal.kind,
    language: goal.language,
    ...(state.goal.languageFocus && { languageFocus: state.goal.languageFocus }),
    skills: withoutWrittenPractice({ ...state, goal }).skills.map((skill) => {
      const subject = headings.get(skill.skillId);

      return {
        area: getSkillArea(skill),
        name: skill.name,
        skillId: skill.skillId,
        ...(subject && { subject }),
      };
    }),
    targetDate: state.goal.targetDate,
    today: toIsoDate(context.today),
    writtenOnly: listWrittenOnlyAreas({ ...state, goal }),
    writtenParts: listWrittenParts(context),
  };
}
