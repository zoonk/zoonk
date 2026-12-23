import { type FirstStopTarget } from "@zoonk/core/brands/problems/first-stop-target";
import { getWorkflowMetadata } from "workflow";
import { start } from "workflow/api";
import { type ContentAnalytics } from "../../_shared/content-analytics";
import { trackGenerationFailedStep } from "../../_shared/generation-failed-step";
import { retryPlanConflicts } from "../../_shared/plan-conflict-retry";
import { repeatUntil } from "../../_shared/repeat-until";
import { startOnce } from "../../_shared/run-token";
import { settle } from "../../_shared/workflow-report";
import { lessonImagesWorkflow } from "../../images/lesson-images-workflow";
import { findRequestHoldStep } from "../steps/hold-steps";
import {
  findFirstStopStep,
  needsPracticeStep,
  placeFirstStopStep,
  saveFirstStopStep,
  savePracticeStep,
  writeFirstStopStep,
  writePracticeStep,
} from "./steps/first-stop-steps";

const MAX_WRITES = 2;

type FirstStopContext = {
  analytics: ContentAnalytics;
  goalId: string;
  requestId?: string;
  workflowRunId: string;
};

type FirstStopWriting = Omit<FirstStopContext, "goalId" | "requestId"> & {
  target: FirstStopTarget;
};

async function preparePractice({
  explanation,
  ...input
}: FirstStopWriting & {
  explanation: Awaited<ReturnType<typeof writeFirstStopStep>>["explanation"];
}): Promise<void> {
  if (await needsPracticeStep(input.target.goalId)) {
    const written = await writePracticeStep({ ...input, explanation });
    await savePracticeStep({ ...input, explanation, written });
  }
}

async function writeStop(input: FirstStopWriting): Promise<(() => Promise<unknown>) | null> {
  const { analytics, target } = input;

  const written = await repeatUntil({
    done: ({ problems }) => problems.length === 0,
    run: () => writeFirstStopStep(input),
    times: MAX_WRITES,
  });

  if (written.problems.length > 0) {
    await trackGenerationFailedStep({
      analytics,
      contentKind: "explanation",
      task: "brand-first-stop",
    });

    return null;
  }

  const { isGuest, lessonId, status } = await saveFirstStopStep({ ...input, written });
  await retryPlanConflicts(placeFirstStopStep, { lessonId, target });

  const drawPictures = () =>
    start(lessonImagesWorkflow, [
      { analytics: { ...analytics, contentScope: "personal" }, lessonId },
    ]);

  // What the person can already start on never waits for these.
  return () =>
    settle("firstStopExtras", [
      status === "saved" && !isGuest ? drawPictures() : null,
      preparePractice({ ...input, explanation: written.explanation }),
    ]);
}

/**
 * The plan's opening, written from one person's words and file while its shared lessons are still
 * being written. Resolves once it's in the plan, with what's left to do after; a plan that gets
 * none starts on its first lesson.
 */
export async function writeGoalFirstStop({
  goalId,
  requestId,
  ...context
}: FirstStopContext): Promise<(() => Promise<unknown>) | null> {
  const target = await findFirstStopStep({ goalId, requestId });
  return target && writeStop({ ...context, target });
}

/** For a request that opened a plan already under way: what it adds is this person's own. */
export async function firstStopWorkflow({
  analytics,
  goalId,
  requestId,
}: Omit<FirstStopContext, "workflowRunId"> & { requestId: string }): Promise<void> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const holdId = await findRequestHoldStep(requestId);

  const finish = await writeGoalFirstStop({
    analytics: { ...analytics, ...(holdId && { holdId }) },
    goalId,
    requestId,
    workflowRunId,
  });

  await finish?.();
}

export function startFirstStop(input: Parameters<typeof firstStopWorkflow>[0]): Promise<string> {
  return startOnce(firstStopWorkflow, [input], `brand-first-stop:${input.requestId}`);
}
