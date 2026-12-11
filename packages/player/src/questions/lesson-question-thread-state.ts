import { type LessonQuestionResource } from "@zoonk/core/lesson-questions/contract";
import { type LessonQuestionAction, type LessonQuestionState } from "./lesson-question-state";
import {
  getReconciledAnswerError,
  mergeEarlierQuestions,
  mergeLatestQuestions,
} from "./lesson-question-state-helpers";

type LessonQuestionThreadAction = Extract<
  LessonQuestionAction,
  {
    type:
      | "earlierThreadLoaded"
      | "earlierThreadLoadFailed"
      | "earlierThreadLoadStarted"
      | "latestThreadReconciled"
      | "threadLoaded"
      | "threadLoadFailed"
      | "threadLoadStarted";
  }
>;

const LESSON_QUESTION_THREAD_ACTION_TYPES: ReadonlySet<LessonQuestionAction["type"]> = new Set([
  "earlierThreadLoaded",
  "earlierThreadLoadFailed",
  "earlierThreadLoadStarted",
  "latestThreadReconciled",
  "threadLoaded",
  "threadLoadFailed",
  "threadLoadStarted",
]);

function getRefreshedPagination({
  state,
  action,
}: {
  state: LessonQuestionState;
  action: Extract<LessonQuestionAction, { type: "threadLoaded" }>;
}) {
  const currentIds = new Set(state.questions.map((question) => question.id));
  const hasOverlap = action.questions.some((question) => currentIds.has(question.id));

  if (state.loadStatus === "ready" && hasOverlap) {
    return { hasMore: state.hasMore, nextCursor: state.nextCursor };
  }

  return { hasMore: action.hasMore, nextCursor: action.nextCursor };
}

function mergeServerQuestions({
  latestQuestions,
  state,
}: {
  latestQuestions: LessonQuestionResource[];
  state: LessonQuestionState;
}): Pick<LessonQuestionState, "questions" | "streamedAnswerIds"> {
  const questions = mergeLatestQuestions({ currentQuestions: state.questions, latestQuestions });
  const taken = new Set(questions);

  const settled = new Set(
    latestQuestions
      .filter((question) => question.status === "completed" && taken.has(question))
      .map((question) => question.id),
  );

  return { questions, streamedAnswerIds: state.streamedAnswerIds.filter((id) => !settled.has(id)) };
}

/**
 * A read starts only while no answer streams, but an answer can start before the read lands: it
 * keeps streaming unless the read already holds its saved or failed end.
 */
function getStillStreamingId({
  action,
  state,
}: {
  action: Extract<LessonQuestionAction, { type: "threadLoaded" }>;
  state: LessonQuestionState;
}): string | null {
  const server = action.questions.find(({ id }) => id === state.activeQuestionId);
  const settled = server?.status === "completed" || server?.status === "failed";
  return settled ? null : state.activeQuestionId;
}

function reduceThreadLoaded({
  action,
  state,
}: {
  action: Extract<LessonQuestionAction, { type: "threadLoaded" }>;
  state: LessonQuestionState;
}): LessonQuestionState {
  const pagination = getRefreshedPagination({ action, state });

  if (action.fromPage && state.loadStatus === "ready") {
    return {
      ...state,
      ...pagination,
      ...mergeServerQuestions({
        latestQuestions: action.questions.filter(({ id }) => id !== state.activeQuestionId),
        state,
      }),
    };
  }

  const streamingId = getStillStreamingId({ action, state });

  return {
    ...state,
    ...pagination,
    activeQuestionId: streamingId,
    answerError: getReconciledAnswerError({
      answerError: state.answerError,
      questions: action.questions,
    }),
    earlierLoadFailed: false,
    error: null,
    isLoadingEarlier: false,
    isRefreshing: false,
    loadStatus: "ready",
    ...mergeServerQuestions({
      latestQuestions: action.questions.filter(({ id }) => id !== streamingId),
      state,
    }),
    requestError: null,
  };
}

export function isLessonQuestionThreadAction(
  action: LessonQuestionAction,
): action is LessonQuestionThreadAction {
  return LESSON_QUESTION_THREAD_ACTION_TYPES.has(action.type);
}

export function reduceLessonQuestionThreadAction({
  action,
  state,
}: {
  action: LessonQuestionThreadAction;
  state: LessonQuestionState;
}): LessonQuestionState {
  switch (action.type) {
    case "threadLoadStarted":
      return {
        ...state,
        error: null,
        isLoadingEarlier: false,
        isRefreshing: true,
        loadStatus: state.loadStatus === "ready" ? "ready" : "loading",
        requestError: null,
      };
    case "threadLoaded":
      return reduceThreadLoaded({ action, state });
    case "threadLoadFailed":
      return state.loadStatus === "ready"
        ? { ...state, isRefreshing: false }
        : {
            ...state,
            error: "load",
            isRefreshing: false,
            loadStatus: "idle",
            requestError: action.reason,
          };
    case "latestThreadReconciled":
      return {
        ...state,
        activeQuestionId: null,
        answerError: getReconciledAnswerError({
          answerError: state.answerError,
          questions: action.questions,
        }),
        error: null,
        ...mergeServerQuestions({ latestQuestions: action.questions, state }),
        requestError: null,
      };
    case "earlierThreadLoadStarted":
      return { ...state, earlierLoadFailed: false, isLoadingEarlier: true };
    case "earlierThreadLoaded":
      return {
        ...state,
        earlierLoadFailed: false,
        hasMore: action.hasMore,
        isLoadingEarlier: false,
        nextCursor: action.nextCursor,
        questions: mergeEarlierQuestions({
          currentQuestions: state.questions,
          earlierQuestions: action.questions,
        }),
      };
    case "earlierThreadLoadFailed":
      return { ...state, earlierLoadFailed: true, isLoadingEarlier: false };
    default:
      return state;
  }
}
