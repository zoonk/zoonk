import { createStepStream } from "@/workflows/_shared/stream-status";
import {
  type CourseContentWrite,
  collectCourseContentTags,
} from "@zoonk/core/cache/revalidate-course-content";
import {
  claimLibraryGeneration,
  finishLibraryGeneration,
} from "@zoonk/core/library/claims/generation-claim";
import { lessonNeedsPlan } from "@zoonk/core/library/curriculum/lesson-needs-plan";
import {
  type JudgedPicture,
  type PlannedPicture,
  dropDecorativePictures,
  judgePlannedPicture,
} from "@zoonk/core/library/curriculum/lesson-pictures";
import {
  type LessonSpecOutcome,
  type PlanResult,
  type PlannedLessonSpecs,
  type SpecAnalytics,
  type SpecInput,
  planDrawnLesson,
  planLesson,
} from "@zoonk/core/library/curriculum/plan-lesson";
import {
  planLessonSplits,
  storeLessonSpecs,
} from "@zoonk/core/library/curriculum/save-lesson-specs";
import { forgetDrawnPlan } from "@zoonk/core/library/generation/forget-drawn-plan";
import {
  isLessonSpecSavedByRun,
  readLessonSpecRunId,
  releaseStaleLessonClaims,
} from "@zoonk/core/library/generation/lesson-generation-state";
import { saveLibraryLessons } from "../../_shared/library-lessons";
import { isRunActive } from "../../_shared/run-activity";
import { type LessonStreamStep } from "./lesson-progress-step";

async function claimSpec({ lessonId, workflowRunId }: SpecInput) {
  const claim = await claimLibraryGeneration({ id: lessonId, target: "lessonSpec", workflowRunId });

  if (claim !== "running") {
    return claim;
  }

  const ownerId = await readLessonSpecRunId(lessonId);

  if (!ownerId || (await isRunActive(ownerId))) {
    return claim;
  }

  await releaseStaleLessonClaims({ lessonId, staleRunId: ownerId });

  return claimLibraryGeneration({ id: lessonId, target: "lessonSpec", workflowRunId });
}

/** The screens are still to be planned, since no drawing can teach this lesson. */
type PlanStart = PlanResult | { status: "needsScreens" };

async function startLessonPlan(input: DrawableInput): Promise<PlanStart> {
  const claim = await claimSpec(input);

  if (claim === "completed") {
    return { status: "ready" };
  }

  if (claim === "running") {
    return { status: "waiting" };
  }

  if (!(await lessonNeedsPlan(input.lessonId))) {
    const finished = await finishLibraryGeneration({
      id: input.lessonId,
      status: "completed",
      target: "lessonSpec",
      workflowRunId: input.workflowRunId,
    });

    return { status: finished ? "ready" : "missing" };
  }

  await using stream = createStepStream<LessonStreamStep>();
  await stream.status({ entityId: input.lessonId, status: "started", step: "planLesson" });

  return (input.withoutDrawing ? null : await planDrawnLesson(input)) ?? { status: "needsScreens" };
}

type DrawableInput = SpecInput & {
  /** Its drawing failed, so it's planned for the screens every other lesson has. */
  withoutDrawing?: boolean;
};

/** Claims the lesson's plan and decides its one idea, when a drawing can teach it. */
export async function planLessonSpecStep(
  input: DrawableInput,
): Promise<CourseContentWrite<PlanStart>> {
  "use step";

  return collectCourseContentTags(() => startLessonPlan(input));
}

/** Plans the lesson's screens without saving them, so each planned picture can be judged in its own step. */
export async function planLessonScreensStep(
  input: SpecInput,
): Promise<CourseContentWrite<PlanResult>> {
  "use step";

  return collectCourseContentTags(() => planLesson(input));
}

/** Internal bridge: a drawn plan whose drawing failed leaves room for a plan with screens. */
export async function forgetDrawnPlanStep(input: {
  lessonId: string;
  workflowRunId: string;
}): Promise<void> {
  "use step";

  await forgetDrawnPlan(input);
}

export async function judgeLessonPictureStep({
  analytics,
  picture,
}: {
  analytics: SpecAnalytics;
  picture: PlannedPicture;
}): Promise<JudgedPicture> {
  "use step";

  return judgePlannedPicture({ analytics, picture });
}

async function planSplitsStep({
  judged,
  planned,
}: {
  judged: readonly JudgedPicture[];
  planned: PlannedLessonSpecs;
}) {
  "use step";
  // The runtime runs a step's body again when its result was lost after the body ended.
  if (await isLessonSpecSavedByRun(planned)) {
    return "ready" as const;
  }

  return planLessonSplits({
    analytics: planned.analytics,
    homeChapterId: planned.homeChapterId,
    lessonId: planned.lessonId,
    provenance: planned.provenance,
    scope: planned.scope,
    specs: dropDecorativePictures({ judged, specs: planned.specs }),
    workflowRunId: planned.workflowRunId,
  });
}

async function storeSpecsStep(input: Parameters<typeof storeLessonSpecs>[0]) {
  "use step";
  const saved = await collectCourseContentTags(() => storeLessonSpecs(input));

  const ready = saved.value.status === "saved" || (await isLessonSpecSavedByRun(input));

  await using stream = createStepStream<LessonStreamStep>();
  await stream.status({ entityId: input.lessonId, status: "completed", step: "planLesson" });
  return { tags: saved.tags, value: ready ? ("ready" as const) : ("missing" as const) };
}

export async function saveLessonSpecStep(
  input: Parameters<typeof planSplitsStep>[0],
): Promise<CourseContentWrite<LessonSpecOutcome>> {
  const plan = await planSplitsStep(input);

  if (!plan || plan === "ready") {
    return { tags: [], value: plan ?? "missing" };
  }

  const { splits, ...spec } = plan;

  const saved =
    splits.lessons.length > 0 ? await saveLibraryLessons(splits) : { tags: [], value: [] };

  const result = await storeSpecsStep({ ...spec, splitIds: saved.value });

  return { tags: [...saved.tags, ...result.tags], value: result.value };
}
