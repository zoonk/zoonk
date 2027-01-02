"use client";

import { CHECK_SLOW_MS } from "@zoonk/learn/_components/check-note";
import { settleWithin } from "@zoonk/utils/timeout";
import { useRef } from "react";
import { fromSpokenGrade } from "./_utils/lesson-results";
import { readMemoryHelp } from "./_utils/memory-help";
import { type SpokenAnswerOutcome } from "./lesson-player-types";
import { type Grading } from "./use-step-grading";

/** @internal */
export const CHECK_BOUNDS = {
  slowMs: CHECK_SLOW_MS,
  timeoutMs: { spoken: 60_000, typed: 45_000 },
} as const;

export async function boundedGrade<T>(ms: number, request: () => Promise<T>): Promise<T | null> {
  const settled = await settleWithin({ ms, request }).catch(() => null);
  return settled?.status === "settled" ? settled.value : null;
}

/** What the screen says about a take that wasn't graded. Undefined for one to send again. */
function readIssue(outcome: SpokenAnswerOutcome | null) {
  return outcome?.status === "graded" || outcome?.status === "failed"
    ? undefined
    : (outcome ?? undefined);
}

type SpokenGrading = Pick<
  Grading,
  "adapters" | "dispatch" | "ensureRun" | "keepGrade" | "resendUnsaved" | "state"
> & {
  /** For a take nobody could hear. */
  keepSaid: (stepId: string) => void;
};

export function useSpokenGrading({
  adapters,
  dispatch,
  ensureRun,
  keepGrade,
  keepSaid,
  resendUnsaved,
  state,
}: SpokenGrading) {
  // After a missed start, grade every later take on this step as heard.
  const missedStartRef = useRef<string | null>(null);

  return async function submitSpokenAnswer({
    attemptId,
    audio,
    durationMs: spokenMs,
    micStartupMs,
    stepId,
  }: {
    attemptId: string;
    audio: Blob;
    durationMs: number;
    micStartupMs?: number;
    stepId: string;
  }) {
    const step = state.steps[stepId];

    if (!step || !adapters.gradeSpokenAnswer || state.phase !== "playing") {
      return;
    }

    dispatch({ stepId, type: "checkStarted" });
    const { gradeSpokenAnswer } = adapters;
    const measured = micStartupMs !== undefined && missedStartRef.current !== stepId;

    const outcome = await boundedGrade(CHECK_BOUNDS.timeoutMs.spoken, () =>
      keepGrade({
        request: ensureRun().then((run) =>
          run
            ? gradeSpokenAnswer({
                attemptId,
                audio,
                durationMs: spokenMs,
                ...(measured && { micStartupMs }),
                ...(state.openerIds.includes(stepId) && { runId: run.runId }),
                stepId,
                ...readMemoryHelp({ helped: state.helped, step }),
              })
            : null,
        ),
        stepId,
      }),
    );

    if (outcome?.status === "graded") {
      dispatch({
        counts: outcome.grade.checked !== false,
        result: fromSpokenGrade({ audio, grade: outcome.grade, step }),
        stepId,
        type: "checkResolved",
      });

      void resendUnsaved();
      return;
    }

    if (outcome?.status === "unheard") {
      keepSaid(stepId);
      return;
    }

    const issue = readIssue(outcome);

    if (outcome?.status === "missedStart") {
      missedStartRef.current = stepId;
    }

    dispatch({
      failedTake: issue
        ? undefined
        : { attemptId, audio, durationMs: spokenMs, micStartupMs, stepId },
      issue,
      stepId,
      type: "checkFailed",
    });
  };
}
