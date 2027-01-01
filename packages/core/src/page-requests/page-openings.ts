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
    await toLearnerBlueprint({ blueprint, language, wording: "read" }),
  );

  return structure ? listChoiceGroups(structure).flatMap((group) => toOptionPick(group)) : [];
}

function toOpenings(lessons: readonly PathItem[]): PageOpening[] {
  return [...new Map(lessons.map((item) => [item.lessonId ?? item.skillId, item])).values()].map(
    ({ lessonId, skillId }) => ({ lessonId, skillId }),
  );
}

/** A plan nobody has touched, its lessons in the order Learn walks them. */
type FreshPlan = { graph: PlanGraph; lessons: PathItem[] };

async function makePlan({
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
}): Promise<FreshPlan> {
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

  const { built, state } = await computePath({
    context: {
      goal,
      items: [],
      plan: { id: crypto.randomUUID(), lastStage: 0 },
      state: getPlanState({ goal, plan: { graph, settings: { examChoices } } }),
      timeZone: "UTC",
    },
    wording: "read",
  });

  return { graph: state.graph, lessons: built.items.filter((item) => item.kind === "lesson") };
}

function firstStage({ lessons }: FreshPlan): PathItem[] {
  return listStages(lessons)[0]?.lessons ?? [];
}

export type ReadingPlan = { course: OpeningCourse; graph: PlanGraph; reading: ExamReading };

async function loadReadingPlan({
  course,
  reading,
}: Omit<ReadingPlan, "graph">): Promise<ReadingPlan> {
  const { language } = course;
  const stored = await findExamSkillGraph({ examBlueprintId: reading.id, language });
  return { course, graph: parsePlanGraph(stored?.graph), reading };
}

/** Internal. The exam's plans: one for each of its jobs, phases or papers. */
export async function listReadingPlans({
  course,
  examId,
}: {
  course: OpeningCourse;
  examId: string;
}): Promise<ReadingPlan[]> {
  const readings = await listExamReadings({ examId, languages: [course.language] });
  return Promise.all(readings.map((reading) => loadReadingPlan({ course, reading })));
}

/** Internal. The plan of someone who picked none of the exam's options: what everyone sits. */
export async function planShared({ course, graph, reading }: ReadingPlan): Promise<FreshPlan> {
  return graph.skills.length > 0
    ? makePlan({ course, examBlueprintId: reading.id, graph })
    : { graph, lessons: [] };
}

/** Internal. A plan for each option of the exam's choices. */
export async function planOptions({ course, graph, reading }: ReadingPlan): Promise<FreshPlan[]> {
  if (graph.skills.length === 0 && !graph.optionSkills?.length) {
    return [];
  }

  const picks = await listOptionPicks({ blueprint: reading, language: course.language });

  return Promise.all(
    picks
      .slice(0, MAX_OPTIONS)
      .map((pick) => makePlan({ course, examBlueprintId: reading.id, examChoices: [pick], graph })),
  );
}

/**
 * Lesson 1 is settled before a learner picks one of the exam's options, so the options count only
 * when the exam has nothing everyone sits: then it's the first lesson of each.
 */
async function openReading(plan: ReadingPlan): Promise<PathItem[]> {
  const usual = firstStage(await planShared(plan));

  return usual.length > 0
    ? usual
    : (await planOptions(plan)).flatMap((option) => firstStage(option).slice(0, 1));
}

async function openCourse(course: OpeningCourse): Promise<PathItem[]> {
  const chapters = await loadCourseOutline({ courseId: course.id, userId: null });
  const graph = toCoursePlanGraph({ chapters, course, startChapterId: null });
  return graph.skills.length > 0 ? firstStage(await makePlan({ course, graph })) : [];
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

  const plans = await listReadingPlans({ course, examId: course.examId });
  const paths = await Promise.all(plans.map((plan) => openReading(plan)));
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
