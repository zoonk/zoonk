import "server-only";
import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import { type LessonCurriculum } from "@zoonk/ai/tasks/_utils/lesson-curriculum";
import { generateLessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type ContentAnalytics, toContentAnalytics } from "../generation/content-analytics";
import { recordPracticeLosses } from "../quality/lesson-quality-decision";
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
    // The judge drops a picture of what the words already say, which is what a child looks at first.
    pictures:
      inputs.prompt.stage === "children" ? [] : listPlannedPictures({ specs: data.lessons }),
    provenance,
    scope: inputs.scope,
    specs: data.lessons.map(({ practiceLosses: _losses, ...spec }) => spec),
    status: "planned",
    workflowRunId,
  };
}
