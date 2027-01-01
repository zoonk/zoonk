"use client";

import { MAX_ANSWER_DURATION_MS } from "@zoonk/core/learner/contract";
import { type LessonStepAnswer } from "@zoonk/core/lesson-player/contract";
import { CHECK_SLOW_MS } from "@zoonk/learn/_components/check-note";
import { useAnswerAttempts } from "@zoonk/learn/_utils/use-answer-attempts";
import { settleWithin } from "@zoonk/utils/timeout";
import { type Dispatch, useEffect, useRef } from "react";
import { fromServerCheck, fromSpokenGrade } from "./_utils/lesson-results";
import { readMemoryHelp } from "./_utils/memory-help";
import { type UngradedAnswers } from "./_utils/ungraded-answers";
import { type LessonPlayerAction, type LessonPlayerState } from "./lesson-player-state";
import { type LessonPlayerAdapters, type PlayableLibraryStep } from "./lesson-player-types";
import { type HeldCheck } from "./use-held-answers";

export type CheckContext = { answer: LessonStepAnswer; step: PlayableLibraryStep };

type RecordContext = CheckContext & { attemptId: string; isCorrect: boolean };

/** @internal */
export const CHECK_BOUNDS = {
  slowMs: CHECK_SLOW_MS,
  timeoutMs: { spoken: 60_000, typed: 45_000 },
} as const;

/** Reads the clock only on the device, so a page can be drawn before anyone opens it. */
function useAnswerDuration(stepStartedAt: number | null): () => number {
  const openedAt = useRef(0);

  useEffect(() => {
    openedAt.current = Date.now();
  }, []);

  return () => {
    const taken = Date.now() - (stepStartedAt ?? openedAt.current);
    return Math.min(Math.max(taken, 0), MAX_ANSWER_DURATION_MS);
  };
}

async function boundedGrade<T>(ms: number, request: () => Promise<T>): Promise<T | null> {
  const settled = await settleWithin({ ms, request }).catch(() => null);
  return settled?.status === "settled" ? settled.value : null;
}

type Grading = {
  adapters: LessonPlayerAdapters;
  dispatch: Dispatch<LessonPlayerAction>;
  ensureRun: () => Promise<{ runId: string } | null>;
  hold: (check: HeldCheck) => void;
  keepGrade: <T>(grade: { request: Promise<T>; stepId: string }) => Promise<T>;
  resendUnsaved: () => Promise<boolean>;
  state: LessonPlayerState;
  ungraded: UngradedAnswers;
};

function usePracticeRetry({ adapters, dispatch, ensureRun, resendUnsaved, state }: Grading) {
  const { startAttempt } = useAnswerAttempts();

  return async function submitRetry({ answer, step }: CheckContext) {
    const run = await ensureRun();

    if (!run || !(await resendUnsaved())) {
      return false;
    }

    const { position } = state;
    const retryRound = state.queue.indexOf(step.id) === position ? 0 : 1;
    const attempt = startAttempt({ answer, key: `${retryRound}:${step.id}` });

    const outcome = await adapters.checkStep({
      answer,
      attemptId: attempt.id,
      durationMs: 0,
      retryRound,
      runId: run.runId,
      stepId: step.id,
      usedHelp: false,
    });

    if (outcome.status !== "checked") {
      return false;
    }

    attempt.confirm();

    if (outcome.result.practiceStatus === "deferred") {
      return true;
    }

    const result = fromServerCheck({ answerText: null, result: outcome.result });
    dispatch({ answer, position, result, stepId: step.id, type: "practiceRetried" });
    return true;
  };
}

export function useStepGrading(options: Grading) {
  const { adapters, dispatch, ensureRun, hold, keepGrade, resendUnsaved, state } = options;
  const { startAttempt } = useAnswerAttempts();
  const getAnswerDurationMs = useAnswerDuration(state.stepStartedAt);

  const submitRetry = usePracticeRetry(options);

  const recordInBackground = ({ answer, attemptId, isCorrect, step }: RecordContext) => {
    hold({
      answer,
      answeredAt: new Date().toISOString(),
      attemptId,
      durationMs: getAnswerDurationMs(),
      isCorrect,
      stepId: step.id,
      usedHelp: state.helped.includes(step.id),
    });
  };

  const gradeOnServer = async ({
    answer,
    answerText: localAnswerText,
    step,
  }: CheckContext & { answerText?: string | null }) => {
    const durationMs = getAnswerDurationMs();
    dispatch({ stepId: step.id, type: "checkStarted" });
    const usedHelp = state.helped.includes(step.id);
    const answerText = localAnswerText ?? ("text" in answer ? answer.text : "");
    const attempt = startAttempt({ answer, key: step.id });

    if (state.run.status !== "started") {
      options.ungraded.keep({
        answer,
        attemptId: attempt.id,
        durationMs,
        stepId: step.id,
        usedHelp,
      });
    }

    const outcome = await boundedGrade(CHECK_BOUNDS.timeoutMs.typed, () =>
      keepGrade({
        request: ensureRun().then((run) =>
          run
            ? adapters.checkStep({
                answer,
                attemptId: attempt.id,
                durationMs,
                runId: run.runId,
                stepId: step.id,
                usedHelp,
              })
            : null,
        ),
        stepId: step.id,
      }),
    );

    if (outcome?.status === "checked") {
      attempt.confirm();
      options.ungraded.drop(step.id);

      if (outcome.result.practiceStatus === "deferred") {
        dispatch({ stepId: step.id, type: "practiceDeferred" });
        return;
      }

      dispatch({
        counts: outcome.result.checked,
        result: fromServerCheck({ answerText, result: outcome.result }),
        stepId: step.id,
        type: "checkResolved",
      });

      void resendUnsaved();
      return;
    }

    dispatch({ stepId: step.id, type: "checkFailed" });
  };

  // After a missed start, grade every later take on this step as heard.
  const missedStartRef = useRef<string | null>(null);

  const submitSpokenAnswer = async ({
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
  }) => {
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

    const issue =
      outcome?.status === "limitReached" ||
      outcome?.status === "signUpRequired" ||
      outcome?.status === "slowDown" ||
      outcome?.status === "missedStart" ||
      outcome?.status === "noSpeech"
        ? outcome
        : undefined;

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

  return { gradeOnServer, recordInBackground, submitRetry, submitSpokenAnswer };
}
