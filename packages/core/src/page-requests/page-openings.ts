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

/** Each is a lesson to pay for, so past this many an option's waits for someone to pick it. */
const MAX_OPTIONS = 6;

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

async function listOptionPicks(key: {
  examBlueprintId: string;
  language: string;
}): Promise<ExamChoice[]> {
  const structure = readLearnerExamStructure(
    await loadLearnerBlueprint({ ...key, wording: "store" }),
  );

  return structure ? listChoiceGroups(structure).flatMap((group) => toOptionPick(group)) : [];
}

async function loadGraph(course: OpeningCourse): Promise<PlanGraph> {
  if (course.examBlueprintId) {
    const { examBlueprintId, language } = course;
    return parsePlanGraph((await findExamSkillGraph({ examBlueprintId, language }))?.graph);
  }

  const chapters = await loadCourseOutline({ courseId: course.id, userId: null });
  return toCoursePlanGraph({ chapters, course, startChapterId: null });
}

function toOpenings(lessons: readonly PathItem[]): PageOpening[] {
  return [...new Map(lessons.map((item) => [item.lessonId ?? item.skillId, item])).values()].map(
    ({ lessonId, skillId }) => ({ lessonId, skillId }),
  );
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
 * Internal workflow bridge. Where a stranger who starts from this page begins: their first few
 * lessons, worked out by the planner itself with nothing known about them. Lesson 1 is settled
 * before they pick one of an exam's options, so the options count only when the exam has nothing
 * everyone sits: then it's the first lesson of each.
 */
export async function listPageOpenings(course: OpeningCourse): Promise<PageOpening[]> {
  const { examBlueprintId, language } = course;
  const graph = await loadGraph(course);

  if (graph.skills.length === 0 && !graph.optionSkills?.length) {
    return [];
  }

  const usual = await openPath({ course, examChoices: [], graph });

  if (usual.length > 0 || !examBlueprintId) {
    return toOpenings(usual);
  }

  const picks = await listOptionPicks({ examBlueprintId, language });

  const paths = await Promise.all(
    picks.slice(0, MAX_OPTIONS).map((pick) => openPath({ course, examChoices: [pick], graph })),
  );

  return toOpenings(paths.flatMap((lessons) => lessons.slice(0, 1)));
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
