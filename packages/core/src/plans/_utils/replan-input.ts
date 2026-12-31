import "server-only";
import { type ExamDomains, sizeExamDomains } from "../path/exam-domain-size";
import { keepWithinAim, sizeLanguageGraph } from "../path/language-size";
import { listCoursePlaces, splitAtStart } from "../path/passed-lessons";
import { type PlanGraph, type PlanState } from "../path/plan-state";
import { type PlannerLesson } from "../path/plan-units";
import { getSettledSkillIds } from "../path/settled-skills";
import { getSpareLessons, keepTopicLessons } from "../path/topic-lessons";
import { withoutWrittenPractice } from "../path/written-practice";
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
 * one of its topic's lessons and the chapters' lessons and stand-ins fill only the rest. So does one
 * from a chapter they passed over, or the plan would wait for lessons its course already has.
 */
function makeRoomForDroppedLessons({
  graph,
  items,
  lessons,
  passed,
}: Pick<PathContext, "items"> & {
  graph: PlanGraph;
  lessons: readonly PlannerLesson[];
  passed: readonly PlannerLesson[];
}) {
  const loaded = new Set([...lessons, ...passed].map((lesson) => lesson.lessonId));

  const finished = items.flatMap((item) =>
    item.kind === "lesson" &&
    item.lessonId &&
    !loaded.has(item.lessonId) &&
    isWorkFinished(item.status)
      ? [item.skillId]
      : [],
  );

  const dropped = Map.groupBy(
    [...finished, ...passed.flatMap((lesson) => (lesson.reading ? [] : lesson.skillIds))],
    (skillId) => skillId,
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

  const { courseStart } = loaded;
  const moves = state.settings.chapterMoves ?? [];

  const wantedSkillIds = new Set([
    ...loaded.missedSkillIds,
    ...resolved.skills.flatMap((skill) => (skill.asked ? [skill.skillId] : [])),
  ]);

  const sides =
    courseStart &&
    splitAtStart({
      ...courseStart,
      lessons: keepWithinAim({ lessons: credited, state }),
      moves,
      wantedSkillIds,
    });

  const {
    graph: fullGraph,
    hasLater,
    planned: sizedPlan,
  } = sizeLanguageGraph({
    bands: loaded.bands,
    cefrLevels: loaded.cefrLevels,
    goal: context.goal,
    graph: sized,
    keepSkillIds: new Set([
      ...wantedSkillIds,
      // An easier topic the learner asked for that no chapter teaches yet.
      ...moves.flatMap((move) => (move.chapterId || move.to === "out" ? [] : move.skillIds)),
    ]),
    settledSkillIds,
    sides,
    start: loaded.languageStart,
    state,
  });

  const planned = withoutWrittenPractice({
    goal: context.goal,
    graph: sizedPlan,
    settings: state.settings,
  });

  const { ahead, passed } = (hasLater && sides) || { ahead: credited, passed: [] };

  const lessons = keepPastBasicsBands({
    graph: planned,
    keepSkillIds: loaded.missedSkillIds,
    lessons: ahead,
    pastBasicsAreas: state.settings.pastBasicsAreas,
  });

  const graph = makeRoomForDroppedLessons({
    graph: planned,
    items: context.items,
    lessons,
    passed,
  });

  return {
    fullGraph,
    graph,
    inputs: {
      ...loaded,
      ...(courseStart && { coursePlaces: listCoursePlaces({ ...courseStart, lessons }) }),
      lessons: keepTopicLessons({
        graph,
        items: context.items,
        lessons,
        orders: loaded.lessonOrders,
        settings: state.settings,
        spare: getSpareLessons(context.goal),
        startLessonId: loaded.startLessonId,
        whole: courseStart !== null,
      }),
    },
  };
}
