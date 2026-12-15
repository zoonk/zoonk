import "server-only";
import { type ExamDomains, sizeExamDomains } from "../path/exam-domain-size";
import { keepSituationLessons, sizeLanguageGraph } from "../path/language-size";
import { type PlanState } from "../path/plan-state";
import { type PlannerLesson } from "../path/plan-units";
import { getSettledSkillIds, getStartedSkillIds } from "../path/settled-skills";
import { keepPastBasicsBands } from "./level-bands";
import { type PlanContext } from "./plan-context";
import { type loadPlannerInputs } from "./planner-inputs";
import { isWorkFinished } from "./work-progress";

function keepFinishedTopics({
  items,
  lessons,
}: Pick<PlanContext, "items"> & { lessons: PlannerLesson[] }) {
  if (!lessons.some((lesson) => lesson.linkedSkillIds)) {
    return lessons;
  }

  const finished = new Map(
    items.flatMap((item) =>
      item.lessonId && item.skillId && isWorkFinished(item.status)
        ? [[item.lessonId, item.skillId] as const]
        : [],
    ),
  );

  return lessons.map((lesson) => {
    const saved = finished.get(lesson.lessonId);

    return saved && lesson.linkedSkillIds?.includes(saved)
      ? { ...lesson, skillIds: [saved] }
      : lesson;
  });
}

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
  const credited = keepFinishedTopics({ items: context.items, lessons: loaded.lessons });

  const settledSkillIds = getSettledSkillIds({
    ...loaded,
    items: context.items,
    lessons: credited,
  });

  const sized = sizeExamDomains({
    domains: examDomains,
    graph: resolved,
    lessons: credited,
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
    lessons: credited,
    pastBasicsAreas: state.settings.pastBasicsAreas,
  });

  return {
    fullGraph,
    graph,
    inputs: {
      ...loaded,
      lessons:
        context.goal.kind === "language"
          ? keepSituationLessons({ graph, items: context.items, lessons, settings: state.settings })
          : lessons,
    },
  };
}
