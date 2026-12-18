import {
  type PresentationTarget,
  listPresentationTargets,
} from "@zoonk/core/library/presentations/lesson-presentation";
import {
  claimPresentation,
  drawPresentation,
  finishPresentation,
} from "@zoonk/core/library/presentations/write-presentation";
import { getWorkflowMetadata } from "workflow";
import { settleRunActivity } from "../_shared/run-activity";
import { startOnce, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { checkedFigure } from "../follow-ups/steps/draw-tutor-figure-steps";

async function claim(input: Parameters<typeof claimPresentation>[0]) {
  "use step";
  return claimPresentation(input, settleRunActivity);
}

async function draw(input: Parameters<typeof drawPresentation>[0]) {
  "use step";
  return drawPresentation(input);
}

async function finish(input: Parameters<typeof finishPresentation>[0]) {
  "use step";
  await finishPresentation(input);
}

async function lessonPresentationWorkflow(input: PresentationTarget) {
  "use workflow";
  const target = { ...input, runId: getWorkflowMetadata().workflowRunId };
  const reserved = await claim(target);

  if (!reserved) {
    return;
  }

  const { id, source } = reserved;

  if (source.screen) {
    const result = await checkedFigure({ screen: source.screen });

    const content =
      result.status === "valid"
        ? { explore: result.content, form: source.screen.form, provenance: result.provenance }
        : null;

    await finish({ content, id, runId: target.runId, userId: target.userId });
    return;
  }

  const [result] = await settle("lessonPresentation", [draw({ source, target })]);

  await finish({
    content: result.status === "fulfilled" ? result.value : null,
    id,
    runId: target.runId,
    userId: target.userId,
  });
}

export function startPresentation(target: PresentationTarget) {
  return startOnce(
    lessonPresentationWorkflow,
    [target],
    `presentation:${target.stepId}:${target.key}`,
  );
}

async function targets(input: Parameters<typeof listPresentationTargets>[0]) {
  "use step";
  return listPresentationTargets(input);
}

export async function preparePresentations(input: Parameters<typeof listPresentationTargets>[0]) {
  const planned = await targets(input);

  await settle(
    "startPresentation",
    planned.map(async (target) => {
      const runId = await startPresentation(target);

      if (input.writing) {
        await waitForRun(runId, "1s");
      }
    }),
  );
}

/** The views a goal's learner leads with, drawn while the new lesson's pictures are. */
export async function prepareWrittenLessonViews({
  goalId,
  lessonId,
}: {
  goalId: string;
  lessonId: string;
}) {
  await settle("initialPresentations", [
    preparePresentations({ goalId, lessonIds: [lessonId], writing: true }),
  ]);
}
