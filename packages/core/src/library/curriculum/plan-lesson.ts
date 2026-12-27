import "server-only";
import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import { type BriefedLesson, briefLesson } from "@zoonk/ai/tasks/drawn-lesson/lesson-brief";
import { generateLessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import {
  DRAWN_LESSON_MINUTES,
  type LessonSpec,
} from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type ContentAnalytics, toContentAnalytics } from "../generation/content-analytics";
import { recordPracticeLosses } from "../quality/lesson-quality-decision";
import { QUICK_LESSON_MINUTES } from "../quick-lessons/quick-lesson-identity";
import { getLessonSpecModels } from "./curriculum-scope";
import { type PlannedPicture, listPlannedPictures } from "./lesson-pictures";
import { type LessonSpecInputs, loadLessonSpecInputs } from "./lesson-spec-inputs";
import { type saveLessonSpecs } from "./save-lesson-specs";

export type LessonSpecOutcome = "missing" | "ready" | "waiting";

export type SpecInput = {
  analytics?: ContentAnalytics;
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
 * own screens and a data table is read as it is, so those are planned screen by screen.
 */
function canBeDrawn({ forCompany, prompt }: LessonSpecInputs): boolean {
  return !(forCompany || prompt.targetLanguage || prompt.product || prompt.data);
}

function toDrawnSpec(
  { facts, goal, learner, needs, ...lesson }: BriefedLesson,
  quick?: boolean,
): LessonSpec {
  return {
    ...lesson,
    drawn: { facts, goal, learner, needs },
    estimatedMinutes: quick ? QUICK_LESSON_MINUTES : DRAWN_LESSON_MINUTES,
    screens: [],
  };
}

/** Null when a drawing can't teach it, so its screens are planned one by one (`planLesson`). */
export async function planDrawnLesson({
  analytics,
  lessonId,
  wait = "soon",
  workflowRunId,
}: SpecInput): Promise<PlanResult | null> {
  const inputs = await loadLessonSpecInputs(lessonId);

  if (!inputs) {
    return { status: "missing" };
  }

  if (!canBeDrawn(inputs)) {
    return null;
  }

  const context = toContentAnalytics({ analytics, scope: inputs.scope, workflowRunId });

  const { data, provenance } = await briefLesson({
    ...inputs.prompt,
    analytics: context,
    libraryInput: !inputs.scope.ownerId,
    serviceTier: chooseServiceTier({ wait }),
  });

  return data.made === "drawing"
    ? {
        analytics: context,
        homeChapterId: inputs.homeChapterId,
        lessonId,
        pictures: [],
        provenance,
        scope: inputs.scope,
        specs: data.lessons.map((lesson) => toDrawnSpec(lesson, inputs.prompt.quick)),
        status: "planned",
        workflowRunId,
      }
    : null;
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
