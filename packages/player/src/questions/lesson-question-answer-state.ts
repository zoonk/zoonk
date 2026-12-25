import { type LessonQuestionAction, type LessonQuestionState } from "./lesson-question-state";
import { updateQuestionById } from "./lesson-question-state-helpers";

const LESSON_QUESTION_ANSWER_ACTION_TYPES = [
  "answerChunkReceived",
  "answerCompleted",
  "answerFailed",
  "answerSaved",
  "answerStarted",
] as const satisfies readonly LessonQuestionAction["type"][];

type LessonQuestionAnswerAction = Extract<
  LessonQuestionAction,
  { type: (typeof LESSON_QUESTION_ANSWER_ACTION_TYPES)[number] }
>;

function reduceAnswerStarted({
  action,
  state,
}: {
  action: Extract<LessonQuestionAction, { type: "answerStarted" }>;
  state: LessonQuestionState;
}): LessonQuestionState {
  if (
    state.questions.find((question) => question.id === action.questionId)?.status === "completed"
  ) {
    return state;
  }

  return {
    ...state,
    activeQuestionId: action.questionId,
    answerError: null,
    questions: updateQuestionById({
      questionId: action.questionId,
      questions: state.questions,
      update: (question) => ({ ...question, answer: null, status: "running" }),
    }),
    streamedAnswerIds: [
      ...state.streamedAnswerIds.filter((id) => id !== action.questionId),
      action.questionId,
    ],
  };
}

function reduceAnswerSaved({
  action,
  state,
}: {
  action: Extract<LessonQuestionAction, { type: "answerSaved" }>;
  state: LessonQuestionState;
}): LessonQuestionState {
  return {
    ...state,
    questions: updateQuestionById({
      questionId: action.questionId,
      questions: state.questions,
      update: (question) => ({ ...question, answer: action.answer }),
    }),
    streamedAnswerIds: state.streamedAnswerIds.filter((id) => id !== action.questionId),
  };
}

function reduceAnswerChunk({
  action,
  state,
}: {
  action: Extract<LessonQuestionAction, { type: "answerChunkReceived" }>;
  state: LessonQuestionState;
}): LessonQuestionState {
  if (state.activeQuestionId !== action.questionId) {
    return state;
  }

  return {
    ...state,
    questions: updateQuestionById({
      questionId: action.questionId,
      questions: state.questions,
      update: (question) => ({
        ...question,
        answer: `${question.answer ?? ""}${action.chunk}`,
        status: "running",
      }),
    }),
  };
}

function reduceAnswerFinished({
  action,
  state,
}: {
  action: Extract<LessonQuestionAction, { type: "answerCompleted" | "answerFailed" }>;
  state: LessonQuestionState;
}): LessonQuestionState {
  if (
    (state.activeQuestionId !== null && state.activeQuestionId !== action.questionId) ||
    state.questions.find((question) => question.id === action.questionId)?.status === "completed"
  ) {
    return state;
  }

  const status = action.type === "answerCompleted" ? "completed" : "failed";

  return {
    ...state,
    activeQuestionId: null,
    answerError:
      action.type === "answerFailed"
        ? { questionId: action.questionId, reason: action.reason }
        : null,
    questions: updateQuestionById({
      questionId: action.questionId,
      questions: state.questions,
      update: (question) => ({ ...question, status }),
    }),
  };
}

export function isLessonQuestionAnswerAction(
  action: LessonQuestionAction,
): action is LessonQuestionAnswerAction {
  return LESSON_QUESTION_ANSWER_ACTION_TYPES.some((type) => type === action.type);
}

export function reduceLessonQuestionAnswerAction({
  action,
  state,
}: {
  action: LessonQuestionAnswerAction;
  state: LessonQuestionState;
}): LessonQuestionState {
  switch (action.type) {
    case "answerStarted":
      return reduceAnswerStarted({ action, state: { ...state, requestError: null } });
    case "answerChunkReceived":
      return reduceAnswerChunk({ action, state });
    case "answerSaved":
      return reduceAnswerSaved({ action, state });
    case "answerCompleted":
    case "answerFailed":
      return reduceAnswerFinished({ action, state });
    default:
      return action satisfies never;
  }
}
