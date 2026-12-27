import "server-only";
import { type Course, db } from "@zoonk/db";
import { type ChoiceGroup, findFixedPick, listChoiceGroups } from "../exams/choices/choice-groups";
import { type ExamChoice } from "../exams/choices/exam-choices";
import { getCourseGoalKind } from "../goals/_utils/course-goal-kind";
import { loadCourseOutline } from "../goals/_utils/course-outline";
import { toCoursePlanGraph } from "../goals/_utils/course-plan-graph";
import { findExamSkillGraph } from "../library/curriculum/exam-skill-graph";
import {
  loadLearnerBlueprint,
  readLearnerExamStructure,
} from "../library/exams/words/learner-exam";
import { getPlanState } from "../plans/_utils/plan-context";
import { computePath } from "../plans/path/compute-path";
import { type PathItem } from "../plans/path/path-item";
import { listPathStages } from "../plans/path/path-stages";
import { type PlanGraph, parsePlanGraph } from "../plans/path/plan-state";

/** Each is a lesson to pay for, so past this many a choice's option waits for someone to pick it. */
const MAX_OPENINGS = 6;

type OpeningCourse = Pick<
  Course,
  | "audience"
  | "country"
  | "examBlueprintId"
  | "format"
  | "id"
  | "instrument"
  | "language"
  | "targetLanguage"
  | "title"
>;

/** `lessonId` is null while the topic has no lessons outlined. */
export type PageOpening = { lessonId: string | null; skillId: string | null };

function toOptionPick(group: ChoiceGroup<{ choiceGroup?: string | null; name: string }>) {
  return group.options.map(({ name }): ExamChoice => {
    const others = group.options.filter(
      (option) => option.name !== name && !findFixedPick({ group, name: option.name }),
    );

    const free = [name, ...others.map((option) => option.name)].slice(0, Math.max(1, group.fewest));
    return { group: group.name, subjects: findFixedPick({ group, name }) ?? free };
  });
}

async function listExamPicks(key: {
  examBlueprintId: string;
  language: string;
}): Promise<ExamChoice[][]> {
  const structure = readLearnerExamStructure(
    await loadLearnerBlueprint({ ...key, wording: "store" }),
  );

  const picks = structure
    ? listChoiceGroups(structure).flatMap((group) => toOptionPick(group))
    : [];

  return [[], ...picks.map((pick) => [pick])];
}

async function loadGraph(course: OpeningCourse): Promise<PlanGraph> {
  if (course.examBlueprintId) {
    const { examBlueprintId, language } = course;
    return parsePlanGraph((await findExamSkillGraph({ examBlueprintId, language }))?.graph);
  }

  const chapters = await loadCourseOutline({ courseId: course.id, userId: null });
  return toCoursePlanGraph({ chapters, course, startChapterId: null });
}

/** What Today would show first on a plan nobody has touched. */
async function openPath({
  course,
  examChoices,
  graph,
}: {
  course: OpeningCourse;
  examChoices: readonly ExamChoice[];
  graph: PlanGraph;
}): Promise<PathItem[]> {
  const goal = {
    audience: course.audience,
    contentCountry: course.country,
    details: course.examBlueprintId ? {} : { courseStart: { chapterId: null } },
    examBlueprintId: course.examBlueprintId,
    id: crypto.randomUUID(),
    kind: getCourseGoalKind(course),
    language: course.language,
    openingLessonId: null,
    organizationId: null,
    planRevealedAt: null,
    primaryCourseId: course.examBlueprintId ? null : course.id,
    productId: null,
    targetDate: null,
    targetLanguage: course.targetLanguage,
    title: course.title,
    userId: crypto.randomUUID(),
  };

  const { built } = await computePath({
    context: {
      goal,
      items: [],
      plan: { id: crypto.randomUUID(), lastStage: 0 },
      state: getPlanState({ goal, plan: { graph, settings: { examChoices } } }),
      timeZone: "UTC",
    },
  });

  return listPathStages(built.items)[0]?.blocks[0]?.lessons ?? [];
}

/**
 * Internal workflow bridge. Where a stranger who starts from this page begins, worked out by the
 * planner itself with nothing known about them: their first few lessons, then the first lesson of
 * whoever picks another of the exam's options.
 */
export async function listPageOpenings(course: OpeningCourse): Promise<PageOpening[]> {
  const { examBlueprintId, language } = course;

  const [graph, picks] = await Promise.all([
    loadGraph(course),
    examBlueprintId ? listExamPicks({ examBlueprintId, language }) : [[]],
  ]);

  if (graph.skills.length === 0) {
    return [];
  }

  const [usual = [], ...others] = await Promise.all(
    picks.map((examChoices) => openPath({ course, examChoices, graph })),
  );

  const lessons = [...usual, ...others.flatMap((block) => block.slice(0, 1))];

  return [...new Map(lessons.map((item) => [item.lessonId ?? item.skillId, item])).values()]
    .slice(0, MAX_OPENINGS)
    .map(({ lessonId, skillId }) => ({ lessonId, skillId }));
}

/** Internal workflow bridge. A course the catalog lists as another opens as that one. */
export async function readPageOpenings(courseId: string): Promise<PageOpening[]> {
  const course = await db.query.courses.findFirst({
    columns: { landingPage: false },
    where: { id: courseId },
  });

  if (course?.listedAsId) {
    return readPageOpenings(course.listedAsId);
  }

  return course ? listPageOpenings(course) : [];
}
