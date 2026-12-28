import "server-only";
import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import { type LessonCurriculum } from "@zoonk/ai/tasks/_utils/lesson-curriculum";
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
import { type ContentAnalytics, toContentAnalytics } from "../generation/content-analytics";
import { recordPracticeLosses } from "../quality/lesson-quality-decision";
import { QUICK_LESSON_MINUTES } from "../quick-lessons/quick-lesson-identity";
import { listLessonTools } from "../tool-lessons/lesson-tools";
import { getLessonSpecModels } from "./curriculum-scope";
import { type PlannedPicture, listPlannedPictures } from "./lesson-pictures";
import { type LessonSpecInputs, loadLessonSpecInputs } from "./lesson-spec-inputs";
import { type saveLessonSpecs } from "./save-lesson-specs";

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
 * A company changes its lessons line by line, a language is heard and said, a product is used on its
 * own screens and a data table is read as it is, so those are planned screen by screen. So is a
 * school's, whose every screen says which part of the curriculum it teaches, and one for a child, who
 * reads by the rules of their age.
 */
function startsFromBrief({
  curriculum,
  inputs: { forCompany, prompt },
}: {
  curriculum: SpecInput["curriculum"];
  inputs: LessonSpecInputs;
}): boolean {
  return !(
    forCompany ||
    curriculum ||
    prompt.data ||
    prompt.product ||
    prompt.stage ||
    prompt.targetLanguage
  );
}

function toBriefedSpec(
  { facts, goal, learner, needs, practice, ...lesson }: BriefedLesson,
  { made, quick }: { made: (typeof LESSON_MAKINGS)[number]; quick?: boolean },
): LessonSpec {
  return {
    ...lesson,
    brief: { facts, goal, learner, made, needs, practice },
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

  if (!startsFromBrief({ curriculum, inputs })) {
    return null;
  }

  const context = toContentAnalytics({ analytics, scope: inputs.scope, workflowRunId });

  const { data, provenance } = await briefLesson({
    ...inputs.prompt,
    analytics: context,
    libraryInput: !inputs.scope.ownerId,
    serviceTier: chooseServiceTier({ wait }),
    tools: listLessonTools(),
  });

  return {
    analytics: context,
    homeChapterId: inputs.homeChapterId,
    lessonId,
    pictures: [],
    provenance,
    scope: inputs.scope,
    specs: data.lessons.map((lesson) =>
      toBriefedSpec(lesson, { made: data.made, quick: inputs.prompt.quick }),
    ),
    status: "planned",
    workflowRunId,
  };
}

export async function planLesson({
  analytics,
  curriculum,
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
    curriculum,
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
    // The judge drops a picture of what the words already say, and someone still in school looks first.
    pictures: inputs.prompt.stage ? [] : listPlannedPictures({ specs: data.lessons }),
    provenance,
    scope: inputs.scope,
    specs: data.lessons.map(({ practiceLosses: _losses, ...spec }) => spec),
    status: "planned",
    workflowRunId,
  };
}
