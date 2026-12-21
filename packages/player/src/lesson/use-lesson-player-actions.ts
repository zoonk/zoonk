"use client";
import { type AnalyticsEvent } from "@zoonk/core/analytics/events";
import { gradeStepAnswer } from "@zoonk/core/lesson-player/grade-step-answer";
import { disputeSpokenTake } from "@zoonk/learn/speech/spoken-dispute";
import { type Dispatch, useCallback, useEffect, useEffectEvent, useMemo } from "react";
import { fromLocalGrade, revealGuess } from "./_utils/lesson-results";
import { isServerGradedAnswer } from "./_utils/lesson-steps";
import { type LessonPlayerActions } from "./lesson-player-context";
import {
  type LessonPlayerAction,
  type LessonPlayerState,
  getCurrentStep,
} from "./lesson-player-state";
import {
  type LessonPlayerAdapters,
  type LessonPlayerLesson,
  type PlayableLibraryStep,
} from "./lesson-player-types";
import { useLessonRun } from "./use-lesson-run";
import { usePageLifecycle } from "./use-page-lifecycle";
import { type CheckContext, useStepGrading } from "./use-step-grading";
import { CANT_TALK_TODAY, CANT_WRITE_TODAY, setChosenToday } from "./use-today-choice";

type ActionsInput = {
  adapters: LessonPlayerAdapters;
  dispatch: Dispatch<LessonPlayerAction>;
  learnerId: string | null;
  lesson: Pick<LessonPlayerLesson, "id" | "language" | "steps">;
  state: LessonPlayerState;
  track: (event: AnalyticsEvent) => void;
  writeExampleLines: () => void;
};

function analyticsFor(check: CheckContext, lessonId: string): AnalyticsEvent | null {
  if (check.step.kind === "activity") {
    return {
      name: "Activity Used",
      properties: { lesson_id: lessonId, template: check.step.content.template },
    };
  }

  return null;
}

function revealWithoutGuess({
  dispatch,
  step,
}: {
  dispatch: Dispatch<LessonPlayerAction>;
  step: PlayableLibraryStep | undefined;
}): boolean {
  const revealed = step?.kind === "hook" ? revealGuess({ optionId: null, step }) : null;

  if (!step || !revealed) {
    return false;
  }

  dispatch({ answer: null, stepId: step.id, type: "selectAnswer" });
  dispatch({ counts: false, result: revealed, stepId: step.id, type: "checkResolved" });
  return true;
}

function useCompletionSave({
  adapters,
  closeClock,
  dispatch,
  ensureRun,
  flushUnsaved,
  startRun,
  state,
}: Pick<ActionsInput, "adapters" | "dispatch" | "state"> &
  Pick<ReturnType<typeof useLessonRun>, "closeClock" | "ensureRun" | "flushUnsaved" | "startRun">) {
  const saveCompletion = useEffectEvent(async () => {
    const [allSaved, run] = await Promise.all([flushUnsaved(), ensureRun()]);

    const outcome =
      allSaved && run
        ? await adapters
            .completeLesson({
              runId: run.runId,
              ...(state.skippedWritingStepIds.length > 0 && {
                skippedWritingStepIds: state.skippedWritingStepIds,
              }),
            })
            .catch(() => null)
        : null;

    if (outcome?.status === "completed") {
      closeClock();
      dispatch({ result: outcome.completion, type: "completionSaved" });
      return;
    }

    const [restarted, pictures] =
      outcome?.status === "incomplete"
        ? await Promise.all([
            startRun(run ? { runId: run.runId } : undefined).catch(() => null),
            adapters.getLessonPictures?.().catch(() => []) ?? Promise.resolve([]),
          ])
        : [null, []];

    if (restarted?.reason === "started") {
      dispatch({
        answers: restarted.answers,
        optionalStepIds: restarted.optionalStepIds,
        pictures,
        place: restarted.place,
        runId: restarted.runId,
        type: "runResynced",
      });

      return;
    }

    dispatch({ type: "completionFailed" });
  });

  const isSaving = state.phase === "completed" && state.completion?.status === "saving";

  useEffect(() => {
    if (isSaving) {
      void saveCompletion();
    }
  }, [isSaving]);

  usePageLifecycle({
    onBack: () => {
      if (state.phase === "completed" && state.completion?.status === "failed") {
        dispatch({ type: "completionRetried" });
      }
    },
  });
}

function practiceActions(
  dispatch: Dispatch<LessonPlayerAction>,
  ensureRun: () => unknown,
): Pick<LessonPlayerActions, "editPractice" | "hintShown"> {
  return {
    editPractice: (stepId, key, value) => {
      void ensureRun();
      dispatch({ key, stepId, type: "practiceEdited", value });
    },
    hintShown: (stepId, shown) => {
      if (shown) {
        void ensureRun();
      }

      dispatch({ shown, stepId, type: "hintShown" });
    },
  };
}

export function useLessonPlayerActions(options: ActionsInput) {
  const { adapters, dispatch, lesson, learnerId, state, track, writeExampleLines } = options;
  const lessonRun = useLessonRun({ adapters, dispatch, learnerId, lesson, state });
  const { ensureRun, keepDispute, resendUnsaved } = lessonRun;

  const { gradeOnServer, recordInBackground, submitRetry, submitSpokenAnswer } = useStepGrading({
    ...lessonRun,
    adapters,
    dispatch,
    ensureRun: lessonRun.ensureRunForAnswer,
    state,
  });

  useCompletionSave({ ...lessonRun, adapters, dispatch, state });

  const check = useCallback(() => {
    const step = getCurrentStep(state);
    const answer = step ? state.answers[step.id] : undefined;

    if (!step || !answer || state.phase !== "playing") {
      return;
    }

    writeExampleLines();

    if (answer.kind === "hook") {
      const result = revealGuess({ optionId: answer.optionId, step });
      track({ name: "Hook Answered", properties: { lesson_id: state.lessonId } });
      void ensureRun();

      if (result) {
        dispatch({ counts: false, result, stepId: step.id, type: "checkResolved" });
      }

      return;
    }

    const scene = step.kind === "activity" && step.content.template === "scene";
    const graded = scene ? null : gradeStepAnswer({ answer, language: lesson.language, step });

    if (step.kind === "activity" && step.content.practice && !graded && !scene) {
      return;
    }

    if (scene || isServerGradedAnswer({ answer, isCorrect: graded?.isCorrect, step })) {
      void gradeOnServer({ answer, answerText: graded?.answerText, step });
      return;
    }

    if (!graded) {
      return;
    }

    const event = analyticsFor({ answer, step }, state.lessonId);

    if (event) {
      track(event);
    }

    const attemptId = crypto.randomUUID();

    dispatch({
      counts: graded.checked ?? true,
      result: { ...fromLocalGrade(graded), attemptId, savePending: true },
      stepId: step.id,
      type: "checkResolved",
    });

    recordInBackground({ answer, attemptId, isCorrect: graded.isCorrect, step });
  }, [
    dispatch,
    ensureRun,
    gradeOnServer,
    lesson.language,
    recordInBackground,
    state,
    track,
    writeExampleLines,
  ]);

  const actions = useMemo(
    (): LessonPlayerActions => ({
      acceptRecording: recordingHandler(state, dispatch),
      check,
      continue: () => {
        void ensureRun();
        void resendUnsaved();
        writeExampleLines();
        dispatch({ type: "continue" });
      },
      // Kept pending, so the lesson's end and the next answer reach the server after the dispute.
      disputeSpokenAnswer: (stepId) => {
        const dispute = state.results[stepId]?.dispute;
        const request = adapters.spokenTakes?.dispute;

        if (!dispute || !request) {
          return;
        }

        void keepDispute(
          disputeSpokenTake({
            dispute,
            request,
            update: (next) =>
              dispatch({ dispute: next, stepId, takeId: dispute.takeId, type: "disputeChanged" }),
          }),
        );
      },
      dontKnow: (stepId) => {
        writeExampleLines();

        void ensureRun();

        if (!revealWithoutGuess({ dispatch, step: state.steps[stepId] })) {
          dispatch({ stepId, type: "skipWriting" });
        }
      },
      ...practiceActions(dispatch, ensureRun),
      engage: () => {
        dispatch({ type: "engaged" });

        if (state.run.status === "idle") {
          void ensureRun();
        }
      },
      explainFirst: () => dispatch({ type: "explainFirst" }),
      goBack: () => {
        writeExampleLines();
        dispatch({ direction: "prev", type: "navigate" });
      },
      knowThis: () => dispatch({ type: "knowThis" }),
      restoreSkipped: () => {
        const choice = state.notice === "speakingSkipped" ? CANT_TALK_TODAY : CANT_WRITE_TODAY;
        setChosenToday(choice, false);
        dispatch({ type: "skipRestored" });
      },
      retryCompletion: () => dispatch({ type: "completionRetried" }),
      retryStart: () => void ensureRun(),
      selectAnswer: (stepId, answer) => {
        void ensureRun();
        dispatch({ answer, stepId, type: "selectAnswer" });
      },
      skipSpeaking: (stepIds, { opening }) => dispatch({ opening, stepIds, type: "skipSpeaking" }),
      skipSteps: (stepIds) => dispatch({ stepIds, type: "skipSteps" }),
      skipWriting: () => {
        setChosenToday(CANT_WRITE_TODAY, true);
        dispatch({ type: "skipWriting" });
      },
      startPractice: () => {
        void ensureRun();
        dispatch({ type: "practiceStarted" });
      },
      startRecording: () => dispatch({ type: "recordingStarted" }),
      submitSpokenAnswer: (input) => void submitSpokenAnswer(input),
      tryAgain: () => dispatch({ type: "tryAgain" }),
    }),
    [
      adapters.spokenTakes,
      check,
      dispatch,
      ensureRun,
      keepDispute,
      resendUnsaved,
      state,
      submitSpokenAnswer,
      writeExampleLines,
    ],
  );

  return { actions, reopen: lessonRun.reopen, replayPlaces: lessonRun.replayPlaces, submitRetry };
}

function recordingHandler(
  state: LessonPlayerState,
  dispatch: Dispatch<LessonPlayerAction>,
): NonNullable<LessonPlayerActions["acceptRecording"]> {
  return (stepId, result, retry) => {
    if (result.readings?.kind !== "speak" || getCurrentStep(state)?.id !== stepId) {
      return;
    }

    const answer = {
      answer: { kind: "assignment" as const, pairs: { transcript: result.readings.transcript } },
      kind: "activity" as const,
    };

    if (retry) {
      dispatch({ answer, position: state.position, result, stepId, type: "practiceRetried" });
    } else {
      dispatch({ answer, stepId, type: "selectAnswer" });
      dispatch({ counts: false, result, stepId, type: "checkResolved" });
    }
  };
}
