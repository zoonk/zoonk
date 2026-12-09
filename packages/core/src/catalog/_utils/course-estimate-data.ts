import { type Course, prisma } from "@zoonk/db";
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import {
  getCourseCacheTag,
  getCourseCurriculumCacheTag,
  getExamBlueprintCacheTag,
} from "../../cache/tags";
import { NO_EXAM_PICKS } from "../../exams/choices/exam-choices";
import { toListeningExam } from "../../exams/listening/listening-exam";
import { getListeningSkillIds } from "../../exams/listening/listening-skills";
import { loadCourseExam } from "../../goals/_utils/course-exam";
import { getCourseGoalKind } from "../../goals/_utils/course-goal-kind";
import { loadCourseOutline, plansFromCourseOutline } from "../../goals/_utils/course-outline";
import { type CourseOutlineChapter, toCoursePlanGraph } from "../../goals/_utils/course-plan-graph";
import { pinPlanGraphToCourse } from "../../library/curriculum/course-start-graph";
import { readLearnerExamStructure } from "../../library/exams/words/learner-exam";
import { loadSkillPrerequisites } from "../../library/skills/skill-prerequisites";
import { loadBossPlanFacts } from "../../plans/_utils/boss-plan-facts";
import { chooseExamOptionSkills } from "../../plans/_utils/exam-option-skills";
import { PACE_LESSON_LIMIT, loadPaceSamples } from "../../plans/_utils/pace-samples";
import { loadExamFacts } from "../../plans/_utils/planner-exam-facts";
import { resolveMergedSkills } from "../../plans/_utils/planner-inputs";
import { loadGoalPlannerLessons } from "../../plans/_utils/planner-lessons";
import { loadQuickBaseLessons } from "../../plans/_utils/quick-bases";
import { weighGraphForExam } from "../../plans/planner/exam-weights";
import { joinOptionSkills } from "../../plans/planner/option-skills";
import { fromIsoDate } from "../../plans/planner/plan-calendar";
import { choosePace, getPaceFamily } from "../../plans/planner/plan-pace";
import { getCourseEstimateAreas } from "./course-estimate-areas";
import { loadCoursePublishedContent } from "./course-published-content";

async function loadEstimateSourceGraph({
  chapters,
  course,
  exam,
}: {
  chapters: CourseOutlineChapter[];
  course: Pick<Course, "format" | "id" | "language" | "outlineStatus" | "title">;
  exam: Awaited<ReturnType<typeof loadCourseExam>>;
}) {
  if (!chapters.some((chapter) => chapter.lessonIds.length > 0)) {
    return null;
  }

  const fromOutline = plansFromCourseOutline({
    chapterId: null,
    chapters,
    courseFormat: course.format,
    courseId: course.id,
    examGraph: exam?.graph ?? null,
    outlineStatus: course.outlineStatus,
  });

  if (fromOutline) {
    return toCoursePlanGraph({ chapters, course, examGraph: exam?.graph, startChapterId: null });
  }

  if (!exam?.graph.skills.length || exam.language !== course.language) {
    return null;
  }

  const courseIds = [
    ...new Set(joinOptionSkills(exam.graph).skills.flatMap((skill) => skill.courseIds ?? [])),
  ];

  const privateCourses = await prisma.course.count({
    where: { id: { in: courseIds }, visibility: "private" },
  });

  if (courseIds.length === 0 || privateCourses > 0) {
    return null;
  }

  return pinPlanGraphToCourse({ chapters, course, graph: exam.graph });
}

/** Shared by every pace a visitor asks for, so a new pace only plans again. */
export async function loadCourseEstimateData(courseId: string, today: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getCourseCacheTag(courseId), getCourseCurriculumCacheTag(courseId));

  const course = await prisma.course.findFirst({
    omit: { landingPage: true },
    where: { id: courseId, isPublished: true, visibility: "public" },
  });

  if (!course) {
    return null;
  }

  const [chapters, exam] = await Promise.all([
    loadCourseOutline({ courseId, userId: null }),
    loadCourseExam(courseId),
  ]);

  if (exam) {
    cacheTag(getExamBlueprintCacheTag(exam.blueprint.id));
  }

  const sourceGraph = await loadEstimateSourceGraph({ chapters, course, exam });

  if (!sourceGraph) {
    return null;
  }

  /** Only original graph evidence can classify tags; pinning may infer areas. */
  const areaSkills = new Map(
    (exam ? joinOptionSkills(exam.graph) : sourceGraph).skills.map((skill) => [
      skill.skillId,
      skill.area,
    ]),
  );

  const kind = getCourseGoalKind(course);

  const goal = {
    examBlueprintId: exam?.blueprint.id ?? null,
    kind,
    language: course.language,
    primaryCourseId: courseId,
  } as const;

  const graph = await resolveMergedSkills(
    await chooseExamOptionSkills({ goal, graph: sourceGraph, picks: NO_EXAM_PICKS }),
  );

  const skillIds = graph.skills.map((skill) => skill.skillId);

  const [lessons, prerequisites, facts, skills, quickLessons, publishedContent] = await Promise.all(
    [
      loadGoalPlannerLessons({ courseChapters: chapters, goal, graph, userId: null }),
      loadSkillPrerequisites(skillIds),
      loadExamFacts({ goal, graph }),
      prisma.skill.findMany({ where: { id: { in: skillIds } } }),
      loadQuickBaseLessons({
        baseChoices: skillIds.map((skillId) => ({ choice: "quick", skillId })),
      }),
      loadCoursePublishedContent(chapters),
    ],
  );

  if (lessons.length === 0) {
    return null;
  }

  const family = getPaceFamily(course.targetLanguage);

  const samples = await loadPaceSamples({
    family,
    lessonIds: lessons.slice(0, PACE_LESSON_LIMIT).map((lesson) => lesson.lessonId),
    now: fromIsoDate(today),
    userId: null,
  });

  const pace = choosePace({ ...samples, family });

  const bands = new Map(
    skills.flatMap((skill) => (skill.level ? [[skill.id, skill.level] as const] : [])),
  );

  const placeable = [...lessons, ...quickLessons.values()];

  const bossFacts = await loadBossPlanFacts({
    chapterIds: placeable.flatMap((lesson) => lesson.chapterId ?? []),
    examBlueprintId: goal.examBlueprintId,
    goalKind: kind,
    graph,
    lessonIds: placeable.map((lesson) => lesson.lessonId),
    listeningSkillIds: getListeningSkillIds({
      exam: toListeningExam({
        examBlueprint: exam?.blueprint ?? null,
        kind,
        language: course.language,
        targetLanguage: course.targetLanguage,
      }),
      graph,
    }),
    userId: null,
  });

  return {
    areaLabels: getCourseEstimateAreas({
      chapters,
      graph: sourceGraph,
      structure: readLearnerExamStructure(exam?.blueprint),
    }),
    areaSkills,
    bands: kind === "exam" ? new Map() : bands,
    bossFacts,
    chapters,
    facts,
    graph: weighGraphForExam({
      areaShares: facts.areaShares,
      courseWeights: null,
      graph,
      topicLevels: facts.topicLevels,
    }),
    kind,
    lessons,
    pace,
    prerequisites,
    publishedContent,
    quickLessons,
    sourceGraph,
    title: course.title,
  };
}

export type CourseEstimateData = NonNullable<Awaited<ReturnType<typeof loadCourseEstimateData>>>;
