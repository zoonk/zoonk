import "server-only";
import { listMovedSkills } from "../path/chapter-moves";
import { type ExamDomains, sizeExamDomains } from "../path/exam-domain-size";
import { sizeLanguageGraph } from "../path/language-size";
import { type PlanGraph, type PlanState } from "../path/plan-state";
import { type PlannerLesson } from "../path/plan-units";
import { getSettledSkillIds, getStartedSkillIds } from "../path/settled-skills";
import { getSpareLessons, keepTopicLessons } from "../path/topic-lessons";
import { keepPastBasicsBands } from "./level-bands";
import { type PathContext } from "./plan-context";
import { type loadPlannerInputs } from "./planner-inputs";
import { isWorkFinished } from "./work-progress";

function keepFinishedTopics({
  items,
  lessons,
}: Pick<PathContext, "items"> & { lessons: PlannerLesson[] }) {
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

/**
 * A lesson the learner finished stays on their path after its chapter or level drops it, so it fills
 * one of its topic's lessons and the chapters' lessons and stand-ins fill only the rest.
 */
function makeRoomForDroppedLessons({
  graph,
  items,
  lessons,
}: Pick<PathContext, "items"> & { graph: PlanGraph; lessons: readonly PlannerLesson[] }) {
  const loaded = new Set(lessons.map((lesson) => lesson.lessonId));

  const dropped = Map.groupBy(
    items.filter(
      (item) =>
        item.kind === "lesson" &&
        item.lessonId &&
        !loaded.has(item.lessonId) &&
        isWorkFinished(item.status),
    ),
    (item) => item.skillId,
  );

  if (dropped.size === 0) {
    return graph;
  }

  return {
    ...graph,
    skills: graph.skills.map((skill) => {
      const count = dropped.get(skill.skillId)?.length ?? 0;
      return count > 0 ? { ...skill, lessons: Math.max(0, skill.lessons - count) } : skill;
    }),
  };
}

/**
 * What the first lesson of a learner past A1 teaches. A goal's own topics join the course's chapters
 * once its plan is made, which can move the start past the lesson they were just told is ready.
 */
function listOpeningSkills({
  cefrLevels,
  languageStart,
  lessons,
  startLessonId,
}: Pick<
  Awaited<ReturnType<typeof loadPlannerInputs>>,
  "cefrLevels" | "languageStart" | "lessons" | "startLessonId"
>): string[] {
  return languageStart === "A2"
    ? lessons
        .filter((lesson) => lesson.lessonId === startLessonId)
        .flatMap((lesson) => lesson.skillIds.filter((id) => cefrLevels?.get(id) === "A2"))
    : [];
}

export function shapePlannerInputs<
  Loaded extends Pick<
    Awaited<ReturnType<typeof loadPlannerInputs>>,
    | "bands"
    | "cefrLevels"
    | "courseStart"
    | "languageStart"
    | "lessonOrders"
    | "lessons"
    | "missedSkillIds"
    | "startLessonId"
  >,
>({
  context,
  examDomains,
  loaded,
  resolved,
  state,
  writtenSkillIds,
}: {
  context: PathContext;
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

  const { graph: fullGraph, planned } = sizeLanguageGraph({
    bands: loaded.bands,
    cefrLevels: loaded.cefrLevels,
    courseStart: loaded.courseStart,
    goal: context.goal,
    graph: sized,
    keepSkillIds: new Set([
      ...loaded.missedSkillIds,
      ...getStartedSkillIds(context.items),
      ...listOpeningSkills(loaded),
      // An easier chapter the learner asked for, from below the level they started at.
      ...listMovedSkills({ moves: state.settings.chapterMoves ?? [], to: "next" }),
    ]),
    settledSkillIds,
    start: loaded.languageStart,
    state,
  });

  const lessons = keepPastBasicsBands({
    graph: planned,
    keepSkillIds: loaded.missedSkillIds,
    lessons: credited,
    pastBasicsAreas: state.settings.pastBasicsAreas,
  });

  const graph = makeRoomForDroppedLessons({ graph: planned, items: context.items, lessons });

  return {
    fullGraph,
    graph,
    inputs: {
      ...loaded,
      lessons: keepTopicLessons({
        graph,
        items: context.items,
        lessons,
        orders: loaded.lessonOrders,
        settings: state.settings,
        spare: getSpareLessons(context.goal),
        startLessonId: loaded.startLessonId,
      }),
    },
  };
}
