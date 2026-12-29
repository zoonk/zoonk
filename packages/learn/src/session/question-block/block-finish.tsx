"use client";

import { useExtracted } from "next-intl";
import { EnterButton } from "../../_components/enter-button";
import { FINISH_READY_ID, FinishReady } from "../../_components/finish-ready";
import { TaskActionBar, TaskActions, TaskBody } from "../../_components/task-layout";
import { focusWhenLost } from "../../_utils/is-focus-lost";
import { type QuestionBlockPhase } from "./question-block-state";
import { QuestionBlockStatus } from "./question-block-status";
import { type useQuestionBlock } from "./use-question-block";

/** Completing it can prepare the rest of the day (AI work), so it waits for this tap. */
function FinishAction({ onFinish }: { onFinish: () => void }) {
  const t = useExtracted();

  return (
    <TaskActions>
      <EnterButton aria-describedby={FINISH_READY_ID} onClick={onFinish} ref={focusWhenLost}>
        {t({
          description:
            "[finish-button] Completes an activity, submits answers, or closes the summary.",
          message: "Finish",
        })}
      </EnterButton>
    </TaskActions>
  );
}

export function isFinishPhase(phase: QuestionBlockPhase): boolean {
  return phase.kind === "finishReady" || phase.kind === "finishFailed";
}

/** Every question is answered: what's left is to finish, or to try again. */
export function BlockFinish({ run }: { run: ReturnType<typeof useQuestionBlock> }) {
  const { failures, phase } = run.state;
  const isReady = phase.kind === "finishReady";

  return (
    <>
      <TaskBody data-slot="question-block">{isReady && <FinishReady />}</TaskBody>

      <TaskActionBar arrives>
        <QuestionBlockStatus
          failures={failures}
          onRetryAnswer={run.retry}
          onRetryFinish={run.retryFinish}
          phase={phase}
        />
        {isReady && <FinishAction onFinish={run.retryFinish} />}
      </TaskActionBar>
    </>
  );
}
