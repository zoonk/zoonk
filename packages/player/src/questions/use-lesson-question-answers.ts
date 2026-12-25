"use client";

import { type Dispatch, use, useRef } from "react";
import { UpdateFigure } from "../lesson/steps/applied-figures-context";
import { streamLessonQuestionAnswerRequest } from "./lesson-question-answer-stream";
import { type LessonQuestionConnection, getLessonQuestionRequest } from "./lesson-question-api";
import { type LessonQuestionContext } from "./lesson-question-context";
import { type LessonQuestionSessionAction } from "./lesson-question-sessions";
import { type LessonQuestionAction, type LessonQuestionState } from "./lesson-question-state";
import {
  hasOtherAnswerInProgress,
  isRetryableLessonQuestionStatusError,
} from "./lesson-question-status";

export function useLessonQuestionAnswers({
  connection,
  canAskQuestions,
  dispatch,
  dispatchToContext,
  getState,
  state,
}: {
  connection: LessonQuestionConnection;
  canAskQuestions: boolean;
  dispatch: Dispatch<LessonQuestionAction>;
  dispatchToContext: Dispatch<LessonQuestionSessionAction>;
  getState: (context: LessonQuestionContext) => LessonQuestionState;
  state: LessonQuestionState;
}) {
  const updateFigure = use(UpdateFigure);
  const answerChecksInFlight = useRef(new Set<string>());

  const reconcileAnswerFailure = async ({
    context,
    questionId,
    reason,
  }: { context: LessonQuestionContext } & Extract<
    LessonQuestionAction,
    { type: "answerFailed" }
  >) => {
    const dispatchToSession = (action: LessonQuestionAction) =>
      dispatchToContext({ action, context });

    const result = await getLessonQuestionRequest({ connection, questionId });

    if (result.status === "error" || result.data.status === "pending") {
      dispatchToSession({ questionId, reason, type: "answerFailed" });
      return;
    }

    const question = result.data;
    dispatchToSession({ questions: [question], type: "latestThreadReconciled" });

    if (question.status === "failed") {
      dispatchToSession({ questionId, reason, type: "answerFailed" });
    }
  };

  const streamAnswer = async ({
    context,
    questionId,
  }: {
    context: LessonQuestionContext;
    questionId: string;
  }) => {
    const currentState = getState(context);

    const dispatchToSession = (action: LessonQuestionAction) =>
      dispatchToContext({ action, context });

    if (
      currentState.activeQuestionId ||
      currentState.questions.find((question) => question.id === questionId)?.status === "completed"
    ) {
      return;
    }

    dispatchToSession({ questionId, type: "answerStarted" });

    const result = await streamLessonQuestionAnswerRequest({
      connection,
      onChunk: (chunk) => dispatchToSession({ chunk, questionId, type: "answerChunkReceived" }),
      onFigure: (figure) =>
        dispatchToSession({ card: { figure }, questionId, type: "cardChanged" }),
      onPlanChange: (change) =>
        dispatchToSession({ change, questionId, type: "planChangeProposed" }),
      onPlanChangesReplaced: (changeIds) =>
        dispatchToSession({ changeIds, type: "planChangesReplaced" }),
      onSaved: () => dispatchToSession({ questionId, type: "answerCompleted" }),
      onSavedAnswer: (answer) => dispatchToSession({ answer, questionId, type: "answerSaved" }),
      onTeachingChange: (teachingChange) => {
        dispatchToSession({ card: { teachingChange }, questionId, type: "cardChanged" });

        if (
          teachingChange.status === "applied" &&
          (context.kind === "step" || context.kind === "answer")
        ) {
          updateFigure?.(context.step.id, { change: teachingChange, figure: null });
        }
      },
      onToolOffer: (offer) => dispatchToSession({ offer, questionId, type: "toolOffered" }),
      questionId,
    });

    if (result.status === "error") {
      await reconcileAnswerFailure({
        context,
        questionId,
        reason: result.error,
        type: "answerFailed",
      });

      return;
    }

    dispatchToSession({ questionId, type: "answerCompleted" });

    if (result.data.memoryChanges.length > 0) {
      dispatchToSession({ changes: result.data.memoryChanges, questionId, type: "memoryUpdated" });
    }
  };

  const busy = state.activeQuestionId !== null || state.creating !== null;

  const retryAnswer = async (questionId: string) => {
    const question = state.questions.find((candidate) => candidate.id === questionId);

    if (
      !canAskQuestions ||
      busy ||
      !question ||
      (question.status !== "failed" && question.status !== "pending") ||
      hasOtherAnswerInProgress({ questionId, questions: state.questions })
    ) {
      return;
    }

    await streamAnswer({ context: state.context, questionId });
  };

  const checkAnswer = async (questionId: string) => {
    const question = state.questions.find((candidate) => candidate.id === questionId);

    if (
      !canAskQuestions ||
      busy ||
      question?.status !== "running" ||
      answerChecksInFlight.current.has(questionId)
    ) {
      return;
    }

    answerChecksInFlight.current.add(questionId);
    const result = await getLessonQuestionRequest({ connection, questionId });
    answerChecksInFlight.current.delete(questionId);

    if (result.status === "error") {
      if (!isRetryableLessonQuestionStatusError(result.error)) {
        dispatch({ questionId, reason: result.error, type: "answerFailed" });
      }

      return;
    }

    if (result.data.status === "running") {
      await streamAnswer({ context: state.context, questionId });
      return;
    }

    dispatch({ questions: [result.data], type: "latestThreadReconciled" });
  };

  return { checkAnswer, retryAnswer, streamAnswer };
}
