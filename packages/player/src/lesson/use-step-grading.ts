"use client";

import { MAX_ANSWER_DURATION_MS } from "@zoonk/core/learner/contract";
import { type LessonStepAnswer } from "@zoonk/core/lesson-player/contract";
import { useAnswerAttempts } from "@zoonk/learn/_utils/use-answer-attempts";
import { createUuid } from "@zoonk/utils/uuid";
import { type Dispatch, useEffect, useRef } from "react";
import { SAID_RESULT, fromServerCheck } from "./_utils/lesson-results";
import { type UngradedAnswers } from "./_utils/ungraded-answers";
import { type LessonPlayerAction, type LessonPlayerState } from "./lesson-player-state";
import { type LessonPlayerAdapters, type PlayableLibraryStep } from "./lesson-player-types";
import { type HeldCheck } from "./use-held-answers";
import { CHECK_BOUNDS, boundedGrade, useSpokenGrading } from "./use-spoken-grading";

export type CheckContext = { answer: LessonStepAnswer; step: PlayableLibraryStep };

type RecordContext = CheckContext & { attemptId: string; isCorrect: boolean };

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

export type Grading = {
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

  const submitSpokenAnswer = useSpokenGrading({
    ...options,
    keepSaid: (stepId) => {
      const attemptId = createUuid();
      const answer = { kind: "said" } as const;
      const step = state.steps[stepId];

      if (step) {
        const result = { ...SAID_RESULT, attemptId, savePending: true };
        dispatch({ answer, counts: false, result, stepId, type: "checkResolved" });
        recordInBackground({ answer, attemptId, isCorrect: false, step });
      }
    },
  });

  return { gradeOnServer, recordInBackground, submitRetry, submitSpokenAnswer };
}
