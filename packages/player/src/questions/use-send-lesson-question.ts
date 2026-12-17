"use client";

import {
  type CreateLessonQuestionInput,
  type LessonQuestionResource,
  type LessonScreenSuggestion,
  type TutorTarget,
} from "@zoonk/core/lesson-questions/contract";
import { type MissionMomentView } from "@zoonk/core/sessions/completion-contract";
import { type Dispatch, useCallback, useRef, useState } from "react";
import {
  type LessonQuestionApiError,
  type LessonQuestionConnection,
  createLessonQuestionRequest,
} from "./lesson-question-api";
import { type LessonQuestionContext } from "./lesson-question-context";
import { getLessonQuestionContextInput } from "./lesson-question-request";
import { getLessonQuestionScope } from "./lesson-question-scope";
import { type LessonQuestionSessionAction } from "./lesson-question-sessions";
import { type LessonQuestionState, type OfferedSuggestion } from "./lesson-question-state";
import { isLessonQuestionAnswerInProgress } from "./lesson-question-status";
import { preloadTutorMarkdown } from "./tutor-markdown-preload";

type PendingQuestionCreateRequest = {
  input: Omit<CreateLessonQuestionInput, "requestId">;
  requestId: string;
};

function shouldGenerateAnswer(status: "pending" | "running" | "completed" | "failed") {
  return status === "pending" || status === "failed";
}

function getQuestionCreateRequest({
  context,
  lessonStepIds,
  pendingRequest,
  question,
  suggestion,
}: {
  context: LessonQuestionContext;
  lessonStepIds: readonly string[];
  pendingRequest: PendingQuestionCreateRequest | null;
  question: string;
  suggestion?: LessonScreenSuggestion;
}): PendingQuestionCreateRequest {
  if (pendingRequest) {
    return pendingRequest;
  }

  return {
    input: {
      context: getLessonQuestionContextInput({ context, lessonStepIds: [...lessonStepIds] }),
      question,
      ...(suggestion && { suggestion }),
    },
    requestId: crypto.randomUUID(),
  };
}

async function settleCreateError({
  context,
  dispatch,
  error,
  onQuestionRejected,
  reconcileThread,
}: {
  context: LessonQuestionContext;
  dispatch: (action: LessonQuestionSessionAction["action"]) => void;
  error: LessonQuestionApiError;
  onQuestionRejected?: (rejected: { context: LessonQuestionContext }) => void;
  reconcileThread: (context: LessonQuestionContext) => Promise<boolean>;
}) {
  if (error.kind === "conflict") {
    const reconciled = await reconcileThread(context);
    dispatch({ type: "questionCreateConflicted" });

    if (reconciled) {
      return;
    }
  }

  dispatch({ reason: error, type: "questionCreateFailed" });

  if (error.kind !== "unknown" && error.kind !== "conflict") {
    onQuestionRejected?.({ context });
  }
}

export function useSendLessonQuestion({
  connection,
  canAskQuestions,
  dispatchToContext,
  getState,
  target,
  lessonStepIds,
  onMissionMoment,
  onQuestionRejected,
  onQuestionSaved,
  reconcileThread,
  state,
  streamAnswer,
}: {
  connection: LessonQuestionConnection;
  canAskQuestions: boolean;
  dispatchToContext: Dispatch<LessonQuestionSessionAction>;
  getState: (context: LessonQuestionContext) => LessonQuestionState;
  target: TutorTarget;
  lessonStepIds: readonly string[];
  onMissionMoment?: (moment: MissionMomentView | null) => void;
  /** The server answered and saved nothing; a lost reply may have saved it, so it isn't one. */
  onQuestionRejected?: (rejected: { context: LessonQuestionContext }) => void;
  onQuestionSaved?: (saved: {
    context: LessonQuestionContext;
    question: LessonQuestionResource;
  }) => void;
  reconcileThread: (context: LessonQuestionContext) => Promise<boolean>;
  state: LessonQuestionState;
  streamAnswer: (input: { context: LessonQuestionContext; questionId: string }) => Promise<void>;
}) {
  const createRequestsInFlight = useRef(new Set<string>());

  const [pendingRequests, setPendingRequests] = useState(
    new Map<string, PendingQuestionCreateRequest>(),
  );

  const submitQuestion = useCallback(
    async ({
      context,
      question,
      suggestion,
    }: {
      context: LessonQuestionContext;
      question: string;
      suggestion?: LessonScreenSuggestion;
    }) => {
      const scope = getLessonQuestionScope(context);
      const currentState = getState(context);

      const dispatch = (action: LessonQuestionSessionAction["action"]) =>
        dispatchToContext({ action, context });

      const pendingRequest = pendingRequests.get(scope) ?? null;
      const blocksNewQuestion = currentState.questions.some(isLessonQuestionAnswerInProgress);

      if (
        !canAskQuestions ||
        (!question && !pendingRequest) ||
        currentState.activeQuestionId ||
        createRequestsInFlight.current.has(scope) ||
        currentState.creating ||
        blocksNewQuestion
      ) {
        return;
      }

      createRequestsInFlight.current.add(scope);
      preloadTutorMarkdown();

      const request = getQuestionCreateRequest({
        context,
        lessonStepIds,
        pendingRequest,
        question,
        suggestion,
      });

      dispatch({
        question: request.input.question,
        suggestion: request.input.suggestion,
        type: "questionCreateStarted",
      });

      const input = { ...request.input, requestId: request.requestId };
      setPendingRequests((current) => new Map(current).set(scope, request));
      const result = await createLessonQuestionRequest({ connection, input, target });
      createRequestsInFlight.current.delete(scope);

      if (result.status !== "error" || result.error.kind !== "unknown") {
        setPendingRequests((current) => new Map([...current].filter(([key]) => key !== scope)));
      }

      if (result.status === "error") {
        await settleCreateError({
          context,
          dispatch,
          error: result.error,
          onQuestionRejected,
          reconcileThread,
        });

        return;
      }

      dispatch({ question: result.data, type: "questionCreated" });

      onQuestionSaved?.({ context, question: result.data });
      onMissionMoment?.(result.data.missionMoment);

      if (shouldGenerateAnswer(result.data.status)) {
        await streamAnswer({ context, questionId: result.data.id });
      }
    },
    [
      connection,
      canAskQuestions,
      dispatchToContext,
      getState,
      target,
      lessonStepIds,
      onMissionMoment,
      onQuestionRejected,
      onQuestionSaved,
      pendingRequests,
      reconcileThread,
      streamAnswer,
    ],
  );

  const send = useCallback(async () => {
    const question = state.draft.trim();

    await submitQuestion({
      context: state.context,
      question,
      suggestion: question === state.suggestion?.question ? state.suggestion.suggestion : undefined,
    });
  }, [state.context, state.draft, state.suggestion, submitQuestion]);

  const sendSuggestion = useCallback(
    ({ question, suggestion }: OfferedSuggestion) =>
      submitQuestion({ context: state.context, question, suggestion }),
    [state.context, submitQuestion],
  );

  const unresolvedQuestion = state.creating
    ? null
    : (pendingRequests.get(getLessonQuestionScope(state.context))?.input.question ?? null);

  return { ask: submitQuestion, send, sendSuggestion, unresolvedQuestion };
}
