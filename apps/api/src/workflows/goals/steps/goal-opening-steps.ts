import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type OnboardingProgress } from "@zoonk/core/analytics/onboarding-progress";
import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "@zoonk/core/cache/revalidate-course-content";
import {
  type SavedGoalOpening,
  findOpeningLesson,
  readSavedGoalOpening,
  saveGoalOpening,
} from "@zoonk/core/goals/goal-opening";
import { getCourseBandContext } from "@zoonk/core/library/curriculum/course-outline-state";
import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { writeGoalOpening } from "@zoonk/core/library/curriculum/goal-opening";
import { type GoalOpeningSkill } from "@zoonk/core/library/curriculum/opening-graph";
import {
  type OutlineChapter,
  saveOutlineChapter,
} from "@zoonk/core/library/curriculum/save-outline-chapter";
import { requestLessonGenerationFor } from "@zoonk/core/lookahead/request-lesson-generation";
import { type ContentAnalytics, toContentAnalytics } from "../../_shared/content-analytics";
import { type LessonContentInput } from "../../lessons/lesson-content-workflow";
import { requestLiveLessonWriting } from "../../lessons/lesson-writing-request";

type RunScope = { analytics?: ContentAnalytics; workflowRunId: string };

export type WrittenOpening = Awaited<ReturnType<typeof writeGoalOpening>>;

export type OpeningLesson = SavedGoalOpening["lesson"];

export async function readSavedGoalOpeningStep(
  goalId: string,
  country: string | null,
  audience?: GoalOpeningSkill["audience"],
): Promise<SavedGoalOpening | null> {
  "use step";

  return readSavedGoalOpening(goalId, country, audience);
}

export async function writeGoalOpeningStep({
  analytics,
  inputs,
  scope,
  workflowRunId,
}: RunScope & { inputs: GoalCurriculumInputs; scope: CurriculumScope }): Promise<WrittenOpening> {
  "use step";

  return writeGoalOpening({
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    inputs,
    scope,
  });
}

export async function findOpeningLessonStep(input: {
  courseId: string;
  skillId: string;
  userId: string;
}): Promise<string | null> {
  "use step";

  return findOpeningLesson(input);
}

/**
 * The caller holds the course's outline claim. A run the claim waited on may have taught the skill
 * meanwhile, so its first lesson is taken before a chapter is written into the skill's band.
 */
export async function saveOpeningChapterStep({
  analytics,
  chapter,
  opening,
  provenance,
  scope,
  serviceTier,
  userId,
  workflowRunId,
}: RunScope & {
  chapter: OutlineChapter;
  opening: GoalOpeningSkill;
  provenance: WrittenOpening["provenance"];
  scope: CurriculumScope;
  serviceTier?: ServiceTier;
  userId: string;
}): Promise<CourseContentWrite<string | null>> {
  "use step";

  const { course, skill } = opening;

  return collectCourseContentTags(async () => {
    const taught = await findOpeningLesson({ courseId: course.id, skillId: skill.id, userId });

    if (taught) {
      return taught;
    }

    const band = await getCourseBandContext({ courseId: course.id, level: skill.level });

    await saveOutlineChapter({
      analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
      chapter,
      courseId: course.id,
      goalSkills: [skill],
      level: skill.level,
      position: band.nextPosition,
      provenance,
      scope,
      serviceTier,
      workflowRunId,
    });

    // The chapter can resolve to one the course already has, whose first lesson may teach another skill.
    return findOpeningLesson({ courseId: course.id, skillId: skill.id, userId });
  });
}

export async function saveGoalOpeningStep(input: {
  audience?: GoalOpeningSkill["audience"];
  country: string | null;
  goalId: string;
  lessonId: string;
  opening: GoalOpeningSkill;
}): Promise<OpeningLesson | null> {
  "use step";

  return saveGoalOpening(input);
}

export type OpeningLessonRequest = { cache: NonNullable<OnboardingProgress["cache"]> } & (
  | { input: LessonContentInput; status: "start" }
  | { status: "generating" | "other" | "ready" }
);

export async function requestOpeningLessonStep({
  analytics,
  lessonId,
  userId,
}: {
  analytics?: ContentAnalytics;
  lessonId: string;
  userId: string;
}): Promise<OpeningLessonRequest> {
  "use step";

  const writing = await requestLiveLessonWriting({
    lessonId,
    request: () => requestLessonGenerationFor({ lessonId, userId }),
  });

  if (writing.status !== "start") {
    return {
      cache: writing.status === "ready" ? "warm" : "cold",
      status:
        writing.status === "ready" || writing.status === "generating" ? writing.status : "other",
    };
  }

  return {
    cache: "cold",
    input: {
      analytics: { ...writing.analytics, ...analytics },
      forExam: writing.forExam,
      lessonId,
      wait: "learner",
    },
    status: "start",
  };
}
