import "server-only";
import { type Course, db } from "@zoonk/db";
import { type ChoiceGroup, findFixedPick, listChoiceGroups } from "../exams/choices/choice-groups";
import { type ExamChoice } from "../exams/choices/exam-choices";
import { getCourseGoalKind } from "../goals/_utils/course-goal-kind";
import { loadCourseOutline } from "../goals/_utils/course-outline";
import { toCoursePlanGraph } from "../goals/_utils/course-plan-graph";
import { findExamSkillGraph } from "../library/curriculum/exam-skill-graph";
import { type ExamReading } from "../library/exams/exam-reading";
import { listExamReadings } from "../library/exams/find-exam-job";
import { readLearnerExamStructure, toLearnerBlueprint } from "../library/exams/words/learner-exam";
import { getPlanState } from "../plans/_utils/plan-context";
import { computePath } from "../plans/path/compute-path";
import { type PathItem } from "../plans/path/path-item";
import { type PlanGraph, parsePlanGraph } from "../plans/path/plan-state";
import { listStages } from "../plans/path/stages";

/** Each is a lesson to pay for, so past this many an option's waits for someone to pick it. */
const MAX_OPTIONS = 6;

type OpeningCourse = Pick<
  Course,
  | "audience"
  | "country"
  | "examId"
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

async function listOptionPicks({
  blueprint,
  language,
}: {
  blueprint: ExamReading;
  language: string;
}): Promise<ExamChoice[]> {
  const structure = readLearnerExamStructure(
    await toLearnerBlueprint({ blueprint, language, wording: "store" }),
  );

  return structure ? listChoiceGroups(structure).flatMap((group) => toOptionPick(group)) : [];
}

function toOpenings(lessons: readonly PathItem[]): PageOpening[] {
  return [...new Map(lessons.map((item) => [item.lessonId ?? item.skillId, item])).values()].map(
    ({ lessonId, skillId }) => ({ lessonId, skillId }),
  );
}

/** What Learn would show first on a plan nobody has touched. */
async function openPath({
  course,
  examBlueprintId = null,
  examChoices = [],
  graph,
}: {
  course: OpeningCourse;
  /** On an exam's page, the notice the plan is for. */
  examBlueprintId?: string | null;
  examChoices?: readonly ExamChoice[];
  graph: PlanGraph;
}): Promise<PathItem[]> {
  const goal = {
    audience: course.audience,
    contentCountry: course.country,
    details: examBlueprintId ? {} : { courseStart: { chapterId: null } },
    examBlueprintId,
    id: crypto.randomUUID(),
    kind: getCourseGoalKind(course),
    language: course.language,
    openingLessonId: null,
    organizationId: null,
    planRevealedAt: null,
    primaryCourseId: examBlueprintId ? null : course.id,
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

  return listStages(built.items)[0]?.lessons ?? [];
}

/**
 * Lesson 1 is settled before a learner picks one of the exam's options, so the options count only
 * when the exam has nothing everyone sits: then it's the first lesson of each.
 */
async function openReading({
  course,
  reading,
}: {
  course: OpeningCourse;
  reading: ExamReading;
}): Promise<PathItem[]> {
  const { language } = course;
  const examBlueprintId = reading.id;
  const graph = parsePlanGraph((await findExamSkillGraph({ examBlueprintId, language }))?.graph);

  if (graph.skills.length === 0 && !graph.optionSkills?.length) {
    return [];
  }

  const usual = await openPath({ course, examBlueprintId, graph });

  if (usual.length > 0) {
    return usual;
  }

  const picks = await listOptionPicks({ blueprint: reading, language });

  const paths = await Promise.all(
    picks
      .slice(0, MAX_OPTIONS)
      .map((pick) => openPath({ course, examBlueprintId, examChoices: [pick], graph })),
  );

  return paths.flatMap((lessons) => lessons.slice(0, 1));
}

async function openCourse(course: OpeningCourse): Promise<PathItem[]> {
  const chapters = await loadCourseOutline({ courseId: course.id, userId: null });
  const graph = toCoursePlanGraph({ chapters, course, startChapterId: null });
  return graph.skills.length > 0 ? openPath({ course, graph }) : [];
}

/**
 * Internal workflow bridge. Where a stranger who starts from this page begins: their first few
 * lessons, worked out by the planner itself with nothing known about them. Each job, phase or paper
 * of an exam opens on its own first lesson.
 */
export async function listPageOpenings(course: OpeningCourse): Promise<PageOpening[]> {
  if (!course.examId) {
    return toOpenings(await openCourse(course));
  }

  const readings = await listExamReadings({ examId: course.examId, languages: [course.language] });

  const paths = await Promise.all(readings.map((reading) => openReading({ course, reading })));
  const [only] = paths;

  return toOpenings(
    only && paths.length === 1 ? only : paths.flatMap((lessons) => lessons.slice(0, 1)),
  );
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
