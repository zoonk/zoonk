import "server-only";
import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import { type LessonCurriculum } from "@zoonk/ai/tasks/_utils/lesson-curriculum";
import { isForSchool } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import {
  type BriefedLesson,
  type LESSON_MAKINGS,
  briefLesson,
} from "@zoonk/ai/tasks/drawn-lesson/lesson-brief";
import { generateLessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import {
  BRIEFED_LESSON_MINUTES,
  type LessonSpec,
} from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { planTranslation } from "../../teams/languages/lesson-translation";
import { type ContentAnalytics, toContentAnalytics } from "../generation/content-analytics";
import { isPrivateScope } from "../private-to";
import { recordPracticeLosses } from "../quality/lesson-quality-decision";
import { QUICK_LESSON_MINUTES } from "../quick-lessons/quick-lesson-identity";
import { listLessonTools } from "../tool-lessons/lesson-tools";
import { getLessonSpecModels } from "./curriculum-scope";
import { type PlannedPicture, listPlannedPictures } from "./lesson-pictures";
import { type LessonSpecInputs, loadLessonSpecInputs } from "./lesson-spec-inputs";
import { type saveLessonSpecs } from "./save-lesson-specs";

/** A lesson said again in another language keeps the plan it has. */
const FROM_FIRST_LANGUAGE = { model: "code", promptVersion: "first-language" };

export type LessonSpecOutcome = "missing" | "ready" | "waiting";

export type SpecInput = {
  analytics?: ContentAnalytics;
  /** What a school's official curriculum expects of the lesson, from the unit that names it. */
  curriculum?: LessonCurriculum;
  lessonId: string;
  wait?: CallWait;
  workflowRunId: string;
};

export type SpecAnalytics = ReturnType<typeof toContentAnalytics>;

export type PlannedLessonSpecs = {
  analytics: SpecAnalytics;
  homeChapterId: LessonSpecInputs["homeChapterId"];
  lessonId: string;
  pictures: PlannedPicture[];
  provenance: Parameters<typeof saveLessonSpecs>[0]["provenance"];
  scope: LessonSpecInputs["scope"];
  specs: LessonSpec[];
  workflowRunId: string;
};

export type PlanResult =
  | { status: LessonSpecOutcome }
  | ({ status: "planned" } & PlannedLessonSpecs);

/**
 * A company's page changes its lessons line by line, a language is heard and said, a product is used on
 * its own screens and a data table is read as it is, so those are planned screen by screen.
 */
function startsFromBrief({ forBrand, prompt }: LessonSpecInputs): boolean {
  return !(forBrand || prompt.targetLanguage || prompt.product || prompt.data);
}

function toBriefedSpec(
  { facts, goal, learner, needs, practice, ...lesson }: BriefedLesson,
  {
    curriculum,
    made,
    quick,
  }: { curriculum?: LessonCurriculum; made: (typeof LESSON_MAKINGS)[number]; quick?: boolean },
): LessonSpec {
  return {
    ...lesson,
    brief: { facts, goal, learner, made, needs, practice },
    ...(curriculum && { curriculum }),
    estimatedMinutes: quick ? QUICK_LESSON_MINUTES : BRIEFED_LESSON_MINUTES,
    screens: [],
  };
}

/** Null for a lesson whose screens are planned one by one (`planLesson`). */
export async function planBriefedLesson({
  analytics,
  curriculum,
  lessonId,
  wait = "soon",
  workflowRunId,
}: SpecInput): Promise<PlanResult | null> {
  const inputs = await loadLessonSpecInputs(lessonId);

  if (!inputs) {
    return { status: "missing" };
  }

  if (!startsFromBrief(inputs)) {
    return null;
  }

  const context = toContentAnalytics({ analytics, scope: inputs.scope, workflowRunId });
  const translation = inputs.scope.teamId ? await planTranslation(lessonId) : null;

  if (translation) {
    return {
      analytics: context,
      homeChapterId: inputs.homeChapterId,
      lessonId,
      pictures: [],
      provenance: { ...FROM_FIRST_LANGUAGE, generatedAt: new Date(), runId: workflowRunId },
      scope: inputs.scope,
      specs: [translation],
      status: "planned",
      workflowRunId,
    };
  }

  const { data, provenance } = await briefLesson({
    ...inputs.prompt,
    analytics: context,
    curriculum,
    libraryInput: !isPrivateScope(inputs.scope),
    serviceTier: chooseServiceTier({ wait }),
    stage: inputs.stage,
    tools: listLessonTools({ forSchool: isForSchool({ ...inputs, curriculum }) }),
  });

  return {
    analytics: context,
    homeChapterId: inputs.homeChapterId,
    lessonId,
    pictures: [],
    provenance,
    scope: inputs.scope,
    specs: data.lessons.map((lesson) =>
      toBriefedSpec(lesson, { curriculum, made: data.made, quick: inputs.prompt.quick }),
    ),
    status: "planned",
    workflowRunId,
  };
}

export async function planLesson({
  analytics,
  lessonId,
  wait = "soon",
  workflowRunId,
}: SpecInput): Promise<PlanResult> {
  const inputs = await loadLessonSpecInputs(lessonId);

  if (!inputs) {
    return { status: "missing" };
  }

  const context = toContentAnalytics({ analytics, scope: inputs.scope, workflowRunId });

  const { data, provenance } = await generateLessonSpec({
    ...inputs.prompt,
    analytics: context,
    ...getLessonSpecModels(inputs.scope),
    serviceTier: chooseServiceTier({ wait }),
  });

  await recordPracticeLosses({
    lessonId,
    losses: data.lessons.flatMap((spec, part) =>
      (spec.practiceLosses ?? []).map((loss) => ({ ...loss, part, stage: "plan" as const })),
    ),
    runId: provenance.runId,
  });

  return {
    analytics: context,
    homeChapterId: inputs.homeChapterId,
    lessonId,
    pictures: listPlannedPictures({ specs: data.lessons }),
    provenance,
    scope: inputs.scope,
    specs: data.lessons.map(({ practiceLosses: _losses, ...spec }) => spec),
    status: "planned",
    workflowRunId,
  };
}
