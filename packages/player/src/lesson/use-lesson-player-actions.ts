"use client";
import { type AnalyticsEvent } from "@zoonk/core/analytics/events";
import { gradeStepAnswer, needsPrivateCheck } from "@zoonk/core/lesson-player/grade-step-answer";
import { disputeSpokenTake } from "@zoonk/learn/speech/spoken-dispute";
import { createUuid } from "@zoonk/utils/uuid";
import { type Dispatch, use, useEffect, useEffectEvent } from "react";
import { isMissedTry } from "../activities/_utils/hands-on-tools";
import { fromLocalGrade, revealGuess } from "./_utils/lesson-results";
import { isServerGradedAnswer } from "./_utils/lesson-steps";
import { ungradedAnswers } from "./_utils/ungraded-answers";
import { checkAsGuess } from "./check-as-guess";
import { type LessonPlayerActions } from "./lesson-player-context";
import {
  type LessonPlayerAction,
  type LessonPlayerState,
  getCurrentStep,
} from "./lesson-player-state";
import {
  type LessonPlayerAdapters,
  type LessonPlayerLesson,
  type LessonViewer,
  type PlayableLibraryStep,
} from "./lesson-player-types";
import { practiceActions } from "./practice-actions";
import { useLessonRun } from "./use-lesson-run";
import { usePageLifecycle } from "./use-page-lifecycle";
import { type CheckContext, useStepGrading } from "./use-step-grading";
import {
  CANT_TALK_TODAY,
  CANT_WRITE_TODAY,
  KeptChoicesContext,
  setChosenToday,
} from "./use-today-choice";

type ActionsInput = {
  adapters: LessonPlayerAdapters;
  dispatch: Dispatch<LessonPlayerAction>;
  /** On a company's page every answer is a guess. */
  isPageLesson: boolean;
  lesson: Pick<LessonPlayerLesson, "id" | "language" | "steps">;
  state: LessonPlayerState;
  track: (event: AnalyticsEvent) => void;
  viewer: LessonViewer;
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
    const run = await ensureRun();
    const allSaved = run !== null && (await flushUnsaved());

    const skippedWritingStepIds = state.skippedWritingStepIds.filter(
      (id) => !state.openerIds.includes(id),
    );

    const outcome =
      allSaved && run
        ? await adapters
            .completeLesson({
              runId: run.runId,
              ...(skippedWritingStepIds.length > 0 && { skippedWritingStepIds }),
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

export function useLessonPlayerActions(options: ActionsInput) {
  const { adapters, dispatch, isPageLesson, lesson, state, track, viewer, writeExampleLines } =
    options;

  const lessonRun = useLessonRun({ adapters, dispatch, lesson, state, viewer });
  const { ensureRun, keepDispute, resendUnsaved } = lessonRun;
  const ungraded = ungradedAnswers({ lesson, viewer: lessonRun.viewer });

  const { gradeOnServer, recordInBackground, submitRetry, submitSpokenAnswer } = useStepGrading({
    ...lessonRun,
    adapters,
    dispatch,
    ensureRun: lessonRun.ensureRunForAnswer,
    state,
    ungraded,
  });

  useCompletionSave({ ...lessonRun, adapters, dispatch, state });

  /** What this device could grade by itself: a try stays here, and an answer is recorded. */
  const settle = ({
    answer,
    graded,
    step,
  }: CheckContext & { graded: NonNullable<ReturnType<typeof gradeStepAnswer>> }) => {
    const result = fromLocalGrade(graded);

    if (isMissedTry({ answer, graded, step })) {
      dispatch({ counts: false, isTry: true, result, stepId: step.id, type: "checkResolved" });
      return;
    }

    const event = analyticsFor({ answer, step }, state.lessonId);
    const attemptId = createUuid();

    if (event) {
      track(event);
    }

    dispatch({
      counts: graded.checked ?? true,
      result: { ...result, attemptId, savePending: true },
      stepId: step.id,
      type: "checkResolved",
    });

    recordInBackground({ answer, attemptId, isCorrect: graded.isCorrect, step });
  };

  const check = () => {
    const step = getCurrentStep(state);
    const answer = step ? state.answers[step.id] : undefined;

    if (!step || !answer || state.phase !== "playing") {
      return;
    }

    writeExampleLines();

    if (answer.kind === "hook" || isPageLesson) {
      void ensureRun();
      const { id: lessonId, language } = lesson;
      checkAsGuess({ answer, dispatch, language, lessonId, step, track });
      return;
    }

    const serverOnly = needsPrivateCheck(step);
    const graded = serverOnly ? null : gradeStepAnswer({ answer, language: lesson.language, step });

    if (step.kind === "activity" && step.content.practice && !graded && !serverOnly) {
      return;
    }

    if (serverOnly || isServerGradedAnswer({ answer, isCorrect: graded?.isCorrect, step })) {
      void gradeOnServer({ answer, answerText: graded?.answerText, step });
      return;
    }

    if (graded) {
      settle({ answer, graded, step });
    }
  };

  const kept = use(KeptChoicesContext);

  /** For what comes many times a second, such as typing: a start that failed waits for an answer. */
  const startOnce = () => {
    if (state.run.status === "idle") {
      void ensureRun();
    }
  };

  const actions: LessonPlayerActions = {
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
      ungraded.drop(stepId);

      void ensureRun();

      if (!revealWithoutGuess({ dispatch, step: state.steps[stepId] })) {
        dispatch({ stepId, type: "skipWriting" });
      }
    },
    ...practiceActions({ adapters, dispatch, ensureRun, startOnce }),
    engage: () => {
      dispatch({ type: "engaged" });
      startOnce();
    },
    explainFirst: () => dispatch({ type: "explainFirst" }),
    finishDrawnPlay: (stepId) => dispatch({ stepId, type: "drawnPlayed", works: true }),
    goBack: () => {
      writeExampleLines();
      dispatch({ direction: "prev", type: "navigate" });
    },
    knowThis: () => dispatch({ type: "knowThis" }),
    missDrawnTry: (stepId) => dispatch({ stepId, type: "drawnPlayed", works: false }),
    pickScreen: (stepId) => dispatch({ stepId, type: "navigate" }),
    restoreSkipped: () => {
      const choice = state.notice === "speakingSkipped" ? CANT_TALK_TODAY : CANT_WRITE_TODAY;
      setChosenToday(choice, false, kept);
      dispatch({ type: "skipRestored" });
    },
    retryCompletion: () => dispatch({ type: "completionRetried" }),
    retryStart: () => void ensureRun(),
    selectAnswer: (stepId, answer) => {
      startOnce();
      dispatch({ answer, stepId, type: "selectAnswer" });
    },
    skipSpeaking: (stepIds, { opening }) => dispatch({ opening, stepIds, type: "skipSpeaking" }),
    skipSteps: (stepIds) => dispatch({ stepIds, type: "skipSteps" }),
    skipWriting: () => {
      setChosenToday(CANT_WRITE_TODAY, true, kept);
      dispatch({ type: "skipWriting" });
    },
    startPractice: () => {
      void ensureRun();
      dispatch({ type: "practiceStarted" });
    },
    startRecording: () => dispatch({ type: "recordingStarted" }),
    submitSpokenAnswer: (input) => void submitSpokenAnswer(input),
    tryAgain: () => dispatch({ type: "tryAgain" }),
  };

  const restoreUngraded = () => {
    for (const { answer } of ungraded.read()) {
      dispatch({ answers: [], type: "unsentPlaced", ungraded: answer });
    }
  };

  const { reopen, replayPlaces } = lessonRun;

  return { actions, reopen, replayPlaces, restoreUngraded, submitRetry };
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
