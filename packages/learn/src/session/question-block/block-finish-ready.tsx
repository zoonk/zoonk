"use client";

import { useExtracted } from "next-intl";
import { EnterButton } from "../../_components/enter-button";
import { FINISH_READY_ID, FinishReady } from "../../_components/finish-ready";
import { TaskActions } from "../../_components/task-layout";
import { focusWhenLost } from "../../_utils/is-focus-lost";
import { type QuestionBlockPhase } from "./question-block-state";

export function FinishReadyBody({ phase }: { phase: QuestionBlockPhase }) {
  return phase.kind === "finishReady" ? <FinishReady /> : null;
}

/** Completing it can prepare the rest of the day (AI work), so it waits for this tap. */
export function FinishReadyActions({
  onFinish,
  phase,
}: {
  onFinish: () => void;
  phase: QuestionBlockPhase;
}) {
  const t = useExtracted();

  if (phase.kind !== "finishReady") {
    return null;
  }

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
