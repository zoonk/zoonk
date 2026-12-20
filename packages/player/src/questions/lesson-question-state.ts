import {
  type CreateLessonQuestionInput,
  type LessonQuestionMemoryChange,
  type LessonQuestionResource,
} from "@zoonk/core/lesson-questions/contract";
import { type TutorToolOffer } from "@zoonk/core/lesson-questions/tutor-tool-offer-contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import {
  isLessonQuestionAnswerAction,
  reduceLessonQuestionAnswerAction,
} from "./lesson-question-answer-state";
import { type LessonQuestionApiError } from "./lesson-question-api";
import { type LessonQuestionContext } from "./lesson-question-context";
import {
  answerPlanChange,
  clearSendError,
  endQuestionCreate,
  isSameDraftContext,
  mergeCreatedQuestion,
  replacePlanChanges,
  updateQuestionById,
} from "./lesson-question-state-helpers";
import {
  isLessonQuestionThreadAction,
  reduceLessonQuestionThreadAction,
} from "./lesson-question-thread-state";

type LessonQuestionError = "create" | "load" | null;
type LessonQuestionLoadStatus = "idle" | "loading" | "ready";

export type LessonQuestionState = {
  activeQuestionId: string | null;
  answerError: { questionId: string; reason: LessonQuestionApiError } | null;
  context: LessonQuestionContext;
  /** The question on its way to the server, shown as sent; `draft` is what it took from the composer. */
  creating: (OfferedSuggestion & { draft: string }) | null;
  draft: string;
  earlierLoadFailed: boolean;
  error: LessonQuestionError;
  hasMore: boolean;
  isLoadingEarlier: boolean;
  isOpen: boolean;
  isRefreshing: boolean;
  loadStatus: LessonQuestionLoadStatus;
  memoryChanges: Record<string, LessonQuestionMemoryChange[]>;
  nextCursor: string | null;
  questions: LessonQuestionResource[];
  requestError: LessonQuestionApiError | null;
  streamedAnswerIds: string[];
  suggestion: OfferedSuggestion | null;
};

export type OfferedSuggestion = Pick<CreateLessonQuestionInput, "question" | "suggestion">;

export type LessonQuestionAction =
  | { context: LessonQuestionContext; keepDraft?: boolean; type: "open" }
  | { type: "close" }
  | { type: "threadLoadStarted" }
  | {
      fromPage?: true;
      hasMore: boolean;
      nextCursor: string | null;
      questions: LessonQuestionResource[];
      type: "threadLoaded";
    }
  | { reason: LessonQuestionApiError; type: "threadLoadFailed" }
  | { questions: LessonQuestionResource[]; type: "latestThreadReconciled" }
  | { type: "earlierThreadLoadStarted" }
  | {
      hasMore: boolean;
      nextCursor: string | null;
      questions: LessonQuestionResource[];
      type: "earlierThreadLoaded";
    }
  | { type: "earlierThreadLoadFailed" }
  | { draft: string; type: "draftChanged" }
  | { suggestion: OfferedSuggestion; type: "suggestionChosen" }
  | (OfferedSuggestion & { type: "questionCreateStarted" })
  | { question: LessonQuestionResource; type: "questionCreated" }
  | { reason: LessonQuestionApiError; type: "questionCreateFailed" }
  | { type: "questionCreateConflicted" }
  | { questionId: string; type: "answerStarted" }
  | { chunk: string; questionId: string; type: "answerChunkReceived" }
  | { questionId: string; type: "answerCompleted" }
  | { answer: string; questionId: string; type: "answerSaved" }
  | { changes: LessonQuestionMemoryChange[]; questionId: string; type: "memoryUpdated" }
  | { change: PlanChangeView; questionId: string; type: "planChangeProposed" }
  | { change: PlanChangeView; type: "planChangeAnswered" }
  | { changeIds: string[]; type: "planChangesReplaced" }
  | { offer: TutorToolOffer; questionId: string; type: "toolOffered" }
  | {
      card: Partial<Pick<LessonQuestionResource, "figure" | "teachingChange">>;
      questionId: string;
      type: "cardChanged";
    }
  | {
      questionId: string;
      figure: NonNullable<LessonQuestionResource["figure"]>;
      canApply: boolean;
      type: "figureRefreshed";
    }
  | { questionId: string; reason: LessonQuestionApiError; type: "answerFailed" };

export const INITIAL_LESSON_QUESTION_STATE: LessonQuestionState = {
  activeQuestionId: null,
  answerError: null,
  context: { kind: "lesson" },
  creating: null,
  draft: "",
  earlierLoadFailed: false,
  error: null,
  hasMore: false,
  isLoadingEarlier: false,
  isOpen: false,
  isRefreshing: false,
  loadStatus: "idle",
  memoryChanges: {},
  nextCursor: null,
  questions: [],
  requestError: null,
  streamedAnswerIds: [],
  suggestion: null,
};

function reduceQuestionCreateStarted({
  question,
  state,
  suggestion,
}: {
  question: string;
  state: LessonQuestionState;
  suggestion?: OfferedSuggestion["suggestion"];
}): LessonQuestionState {
  const draft = state.draft.trim() === question ? state.draft : "";

  return {
    ...state,
    creating: { draft, question, ...(suggestion && { suggestion }) },
    draft: draft ? "" : state.draft,
    error: null,
    requestError: null,
  };
}

function reduceQuestionCreated({
  question,
  state,
}: {
  question: LessonQuestionResource;
  state: LessonQuestionState;
}): LessonQuestionState {
  return {
    ...state,
    creating: null,
    error: null,
    questions: mergeCreatedQuestion({ question, questions: state.questions }),
    requestError: null,
  };
}

function reduceQuestionCreateConflicted(state: LessonQuestionState): LessonQuestionState {
  const { creating, draft } = state;

  if (!creating || draft) {
    return { ...state, creating: null };
  }

  return {
    ...state,
    creating: null,
    draft: creating.draft || creating.question,
    suggestion: creating.suggestion
      ? { question: creating.question, suggestion: creating.suggestion }
      : state.suggestion,
  };
}

export function lessonQuestionReducer(
  state: LessonQuestionState,
  action: LessonQuestionAction,
): LessonQuestionState {
  if (isLessonQuestionThreadAction(action)) {
    return reduceLessonQuestionThreadAction({ action, state });
  }

  if (isLessonQuestionAnswerAction(action)) {
    return reduceLessonQuestionAnswerAction({ action, state });
  }

  switch (action.type) {
    case "open":
      return {
        ...state,
        context: action.context,
        draft:
          action.keepDraft || isSameDraftContext({ current: state.context, next: action.context })
            ? state.draft
            : "",
        isOpen: true,
      };
    case "close":
      return { ...state, isOpen: false };
    case "draftChanged":
      return { ...state, ...clearSendError(state), draft: action.draft };
    case "suggestionChosen":
      return {
        ...state,
        ...clearSendError(state),
        draft: action.suggestion.question,
        suggestion: action.suggestion,
      };
    case "questionCreateStarted":
      return reduceQuestionCreateStarted({
        question: action.question,
        state,
        suggestion: action.suggestion,
      });
    case "questionCreated":
      return reduceQuestionCreated({ question: action.question, state });
    case "questionCreateFailed":
      return {
        ...state,
        ...endQuestionCreate(state),
        error: "create",
        requestError: action.reason,
      };
    case "questionCreateConflicted":
      return reduceQuestionCreateConflicted(state);
    case "memoryUpdated":
      return {
        ...state,
        memoryChanges: { ...state.memoryChanges, [action.questionId]: action.changes },
      };
    case "planChangeProposed":
      return {
        ...state,
        questions: updateQuestionById({
          questionId: action.questionId,
          questions: state.questions,
          update: (question) => ({ ...question, planChange: action.change }),
        }),
      };
    case "planChangeAnswered":
      return {
        ...state,
        questions: answerPlanChange({ change: action.change, questions: state.questions }),
      };
    case "planChangesReplaced":
      return {
        ...state,
        questions: replacePlanChanges({ changeIds: action.changeIds, questions: state.questions }),
      };
    case "figureRefreshed":
      return {
        ...state,
        questions: updateQuestionById({
          questionId: action.questionId,
          questions: state.questions,
          update: (question) =>
            question.figure?.id === action.figure.id &&
            question.figure.status === "drawing" &&
            question.teachingChange
              ? {
                  ...question,
                  figure: action.figure,
                  teachingChange: { ...question.teachingChange, canApply: action.canApply },
                }
              : question,
        }),
      };
    case "cardChanged":
      return {
        ...state,
        questions: updateQuestionById({
          questionId: action.questionId,
          questions: state.questions,
          update: (question) => ({ ...question, ...action.card }),
        }),
      };
    case "toolOffered":
      return {
        ...state,
        questions: updateQuestionById({
          questionId: action.questionId,
          questions: state.questions,
          update: (question) => ({ ...question, toolOffer: action.offer }),
        }),
      };
    default:
      return state;
  }
}
