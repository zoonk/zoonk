import { type LessonActivityState } from "@zoonk/core/staff/lesson-activity-runs";
import { reportFromWorkflow } from "../_shared/workflow-report";
import {
  advanceLessonStep,
  claimNextLessonStep,
  endJobStep,
  failLessonStep,
  finishLessonStep,
} from "./steps/lesson-activity-steps";

type DraftKind = Extract<LessonActivityState, { stage: "start" }>["kind"];
type Lane = { jobId: string; kind?: DraftKind; lane: number };

export function getLessonActivitiesLaneToken({ jobId, lane }: Lane): string {
  return `lesson-activities:${jobId}:lane:${lane}`;
}

/** One stage per step, so each model call is its own step and retries alone. */
async function draftLesson({
  jobId,
  kind,
  lessonId,
}: {
  jobId: string;
  kind?: DraftKind;
  lessonId: string;
}) {
  let state: LessonActivityState = { costUsd: 0, kind, lessonId, stage: "start" };

  try {
    while (state.stage !== "done") {
      // oxlint-disable-next-line no-await-in-loop -- Each stage needs the one before it.
      state = await advanceLessonStep(state);
    }

    await finishLessonStep({ jobId, state });
  } catch (error) {
    await Promise.all([
      failLessonStep({ costUsd: state.costUsd, jobId, lessonId }),
      reportFromWorkflow("Drafting a lesson's activities failed", { error }),
    ]);
  }
}

/**
 * One of a staff drafting job's lanes: it drafts the job's next queued lesson until none is left,
 * so a slow lesson holds only its own lane. The last lane to finish ends the job.
 */
export async function lessonActivitiesLaneWorkflow(input: Lane): Promise<void> {
  "use workflow";

  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- A lane drafts one lesson at a time.
    const lessonId = await claimNextLessonStep(input);

    if (!lessonId) {
      break;
    }

    // oxlint-disable-next-line no-await-in-loop -- A lane drafts one lesson at a time.
    await draftLesson({ jobId: input.jobId, kind: input.kind, lessonId });
  }

  await endJobStep(input.jobId);
}
