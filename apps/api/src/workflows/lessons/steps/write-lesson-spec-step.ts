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
  planLesson,
} from "@zoonk/core/library/curriculum/plan-lesson";
import { saveLessonSpecs } from "@zoonk/core/library/curriculum/save-lesson-specs";
import {
  isLessonSpecSavedByRun,
  readLessonSpecRunId,
  releaseStaleLessonClaims,
} from "@zoonk/core/library/generation/lesson-generation-state";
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

async function writeLessonPlan(input: SpecInput): Promise<PlanResult> {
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

  const planned = await planLesson(input);

  if (planned.status !== "planned") {
    await stream.status({ entityId: input.lessonId, status: "completed", step: "planLesson" });
  }

  return planned;
}

/** Plans the lesson without saving it, so each planned picture can be judged in its own step. */
export async function planLessonSpecStep(
  input: SpecInput,
): Promise<CourseContentWrite<PlanResult>> {
  "use step";

  return collectCourseContentTags(() => writeLessonPlan(input));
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

async function saveLessonPlan({
  judged,
  planned,
}: {
  judged: readonly JudgedPicture[];
  planned: PlannedLessonSpecs;
}): Promise<LessonSpecOutcome> {
  // The runtime runs a step's body again when its result was lost after the body ended.
  if (await isLessonSpecSavedByRun(planned)) {
    return "ready";
  }

  const saved = await saveLessonSpecs({
    analytics: planned.analytics,
    homeChapterId: planned.homeChapterId,
    lessonId: planned.lessonId,
    provenance: planned.provenance,
    scope: planned.scope,
    specs: dropDecorativePictures({ judged, specs: planned.specs }),
    workflowRunId: planned.workflowRunId,
  });

  await using stream = createStepStream<LessonStreamStep>();
  await stream.status({ entityId: planned.lessonId, status: "completed", step: "planLesson" });

  return saved.status === "saved" ? "ready" : "missing";
}

export async function saveLessonSpecStep(input: {
  judged: readonly JudgedPicture[];
  planned: PlannedLessonSpecs;
}): Promise<CourseContentWrite<LessonSpecOutcome>> {
  "use step";

  return collectCourseContentTags(() => saveLessonPlan(input));
}
