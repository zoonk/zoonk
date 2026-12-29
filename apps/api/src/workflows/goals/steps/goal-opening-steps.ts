import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type OnboardingProgress } from "@zoonk/core/analytics/onboarding-progress";
import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "@zoonk/core/cache/revalidate-course-content";
import {
  type OpeningScope,
  type OpeningStart,
  type SavedGoalOpening,
  findGoalOpening,
  findOpeningStart,
  opensGoalOnPlan,
  readOpeningLesson,
  readSavedGoalOpening,
  readStartedGoalOpening,
  saveGoalOpening,
} from "@zoonk/core/goals/goal-opening";
import { getCourseBandContext } from "@zoonk/core/library/curriculum/course-outline-state";
import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import {
  findReusableGoalOpening,
  withGoalOpeningBand,
  writeGoalOpening,
} from "@zoonk/core/library/curriculum/goal-opening";
import { type GoalOpeningSkill } from "@zoonk/core/library/curriculum/opening-graph";
import { saveLanguageOpening } from "@zoonk/core/library/curriculum/save-language-opening";
import { type OutlineChapter } from "@zoonk/core/library/curriculum/save-outline-chapter";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "@zoonk/core/library/generation/content-analytics";
import { readGoalLearner } from "@zoonk/core/lookahead/learner-lookahead";
import { requestLessonGenerationFor } from "@zoonk/core/lookahead/request-lesson-generation";
import { saveChapter } from "../../courses/steps/save-chapter";
import { type LessonContentInput } from "../../lessons/lesson-content-workflow";
import { requestLiveLessonWriting } from "../../lessons/lesson-writing-request";

type RunScope = { analytics?: ContentAnalytics; workflowRunId: string };

export type WrittenOpening = Awaited<ReturnType<typeof writeGoalOpening>>;

export type OpeningLesson = SavedGoalOpening["lesson"];

export async function readSavedGoalOpeningStep(
  goalId: string,
  scope: OpeningScope,
): Promise<SavedGoalOpening | null> {
  "use step";

  return readSavedGoalOpening(goalId, scope);
}

export async function findGoalOpeningStep(goalId: string): Promise<OpeningStart | null> {
  "use step";

  return findGoalOpening(goalId);
}

export async function opensGoalOnPlanStep(goalId: string): Promise<boolean> {
  "use step";

  return opensGoalOnPlan(goalId);
}

export async function readStartedGoalOpeningStep(goalId: string): Promise<OpeningStart | null> {
  "use step";

  return readStartedGoalOpening(goalId);
}

export async function readOpeningLessonStep(goalId: string): Promise<OpeningLesson | null> {
  "use step";

  return readOpeningLesson(goalId);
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

export async function findReusableGoalOpeningStep(
  input: Parameters<typeof findReusableGoalOpening>[0],
) {
  "use step";

  return findReusableGoalOpening(input);
}

export async function withOpeningBandStep(input: {
  inputs: GoalCurriculumInputs;
  opening: GoalOpeningSkill;
  scope: CurriculumScope;
}): Promise<GoalOpeningSkill> {
  "use step";

  return withGoalOpeningBand(input);
}

export async function findOpeningStartStep(input: {
  opening: GoalOpeningSkill;
  startsSubject: boolean;
  userId: string;
}): Promise<OpeningStart | null> {
  "use step";

  return findOpeningStart(input);
}

/**
 * The caller holds the course's outline claim. A run the claim waited on may have started the band
 * or taught the skill meanwhile, so that start is taken before a chapter is written into the band.
 */
export async function saveOpeningChapterStep({
  analytics,
  chapter,
  opening,
  provenance,
  scope,
  serviceTier,
  startsSubject,
  userId,
  workflowRunId,
}: RunScope & {
  chapter: OutlineChapter;
  opening: GoalOpeningSkill;
  provenance: WrittenOpening["provenance"];
  scope: CurriculumScope;
  serviceTier?: ServiceTier;
  startsSubject: boolean;
  userId: string;
}): Promise<CourseContentWrite<OpeningStart | null>> {
  const { course, skill } = opening;
  const lookup = { opening, startsSubject, userId };
  const started = await findOpeningStartStep(lookup);

  if (started) {
    return { tags: [], value: started };
  }

  const position = await nextOpeningPositionStep(opening);

  const input = {
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    chapter,
    courseId: course.id,
    goalSkills: [skill],
    level: skill.level,
    position,
    provenance,
    scope,
    serviceTier,
    workflowRunId,
  };

  const saved = scope.targetLanguage
    ? await saveLanguageOpeningStep(input)
    : await saveChapter(input);

  return { tags: saved.tags, value: await findOpeningStartStep(lookup) };
}

async function saveLanguageOpeningStep(input: Parameters<typeof saveLanguageOpening>[0]) {
  "use step";

  return collectCourseContentTags(() => saveLanguageOpening(input));
}

async function nextOpeningPositionStep({ course, skill }: GoalOpeningSkill) {
  "use step";
  const band = await getCourseBandContext({ courseId: course.id, level: skill.level });
  return band.nextPosition;
}

export async function saveGoalOpeningStep(input: {
  goalId: string;
  lessonId: string;
  opening: GoalOpeningSkill;
  scope: OpeningScope;
}): Promise<SavedGoalOpening | null> {
  "use step";

  return saveGoalOpening(input);
}

export type OpeningLessonRequest = { cache: NonNullable<OnboardingProgress["cache"]> } & (
  | { input: LessonContentInput; status: "start" }
  | { status: "generating" | "other" | "ready" }
);

export async function requestOpeningLessonStep({
  analytics,
  goalId,
  lessonId,
}: {
  analytics?: ContentAnalytics;
  goalId: string;
  lessonId: string;
}): Promise<OpeningLessonRequest> {
  "use step";

  const learner = await readGoalLearner(goalId);

  if (!learner) {
    return { cache: "cold", status: "other" };
  }

  const writing = await requestLiveLessonWriting({
    lessonId,
    request: () => requestLessonGenerationFor({ lessonId, userId: learner.userId }),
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
