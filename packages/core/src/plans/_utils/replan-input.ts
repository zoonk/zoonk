import "server-only";
import { type ExamDomains, sizeExamDomains } from "../path/exam-domain-size";
import { keepSituationLessons, sizeLanguageGraph } from "../path/language-size";
import { type PlanState } from "../path/plan-state";
import { getSettledSkillIds, getStartedSkillIds } from "../path/settled-skills";
import { keepPastBasicsBands } from "./level-bands";
import { type PlanContext } from "./plan-context";
import { type loadPlannerInputs } from "./planner-inputs";

export function shapePlannerInputs<
  Loaded extends Pick<
    Awaited<ReturnType<typeof loadPlannerInputs>>,
    "bands" | "currentLanguageLevel" | "lessons" | "missedSkillIds"
  >,
>({
  context,
  examDomains,
  loaded,
  resolved,
  state,
  writtenSkillIds,
}: {
  context: PlanContext;
  examDomains?: ExamDomains;
  loaded: Loaded;
  resolved: PlanState["graph"];
  state: PlanState;
  writtenSkillIds?: readonly string[];
}) {
  const settledSkillIds = getSettledSkillIds({ ...loaded, items: context.items });

  const sized = sizeExamDomains({
    domains: examDomains,
    graph: resolved,
    lessons: loaded.lessons,
    settled: settledSkillIds,
    written: new Set(writtenSkillIds),
  });

  const { graph: fullGraph, planned: graph } = sizeLanguageGraph({
    bands: loaded.bands,
    currentLevel: loaded.currentLanguageLevel,
    goal: context.goal,
    graph: sized,
    keepSkillIds: new Set([...loaded.missedSkillIds, ...getStartedSkillIds(context.items)]),
    settledSkillIds,
    state,
  });

  const lessons = keepPastBasicsBands({
    graph,
    keepSkillIds: loaded.missedSkillIds,
    lessons: loaded.lessons,
    pastBasicsAreas: state.settings.pastBasicsAreas,
  });

  const keepLessonIds = new Set([
    ...context.items.flatMap((item) =>
      item.status !== "todo" && item.lessonId ? [item.lessonId] : [],
    ),
    ...(state.settings.deepenings ?? []).flatMap((deepening) => deepening.lessonIds),
  ]);

  return {
    fullGraph,
    graph,
    inputs: {
      ...loaded,
      lessons:
        context.goal.kind === "language"
          ? keepSituationLessons({ graph, keepLessonIds, lessons })
          : lessons,
    },
  };
}
