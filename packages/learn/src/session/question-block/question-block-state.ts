import { type AnswerSender } from "../../mistakes/drill/drill-types";
import {
  type StudyAnswerFeedback,
  type StudyBlockDetail,
  type StudyMomentView,
  type StudyQuestionAnswer,
} from "../session-types";

export type SentAnswer = { answer: StudyQuestionAnswer; durationMs: number; sender: AnswerSender };

export type QuestionBlockPhase =
  | { kind: "answering" }
  | ({ kind: "checking" } & SentAnswer)
  | { answer: StudyQuestionAnswer; feedback: StudyAnswerFeedback; kind: "feedback" }
  | ({ kind: "answerFailed" } & SentAnswer)
  | { kind: "alreadyAnswered" }
  | { kind: "finishing" }
  | { kind: "finishReady" }
  | { kind: "finishFailed" }
  | { kind: "finished"; moment: StudyMomentView | null };

export type QuestionBlockState = {
  /**
   * `answer` is null for a question answered on its lesson screen, and `blank` one that counts
   * neither way: left blank, or one nobody could check.
   */
  answers: Record<
    string,
    { answer: StudyQuestionAnswer | null; blank: boolean; isCorrect: boolean }
  >;
  failures: number;
  index: number;
  phase: QuestionBlockPhase;
  /** The question asked as it is, since the learner can't answer its lesson screen today. */
  plainItemId?: string;
};

type QuestionBlockAction =
  | ({ type: "check" } & SentAnswer)
  | { answer: StudyQuestionAnswer; feedback: StudyAnswerFeedback; itemId: string; type: "answered" }
  | { type: "answerFailed" }
  | { type: "alreadyAnswered" }
  | { type: "next" }
  | { type: "finish" }
  | { type: "finishFailed" }
  | { moment: StudyMomentView | null; type: "finished" }
  | { blank: boolean; isCorrect: boolean; itemId: string; type: "screenAnswered" }
  | { itemId: string; type: "screenUnplayable" };

function firstUnanswered({ questions }: StudyBlockDetail): number {
  const index = questions.findIndex((question) => question.answered === null);
  return index === -1 ? questions.length : index;
}

/** A fully answered block still needs a click before completion can start any AI work. */
export function createQuestionBlockState(detail: StudyBlockDetail): QuestionBlockState {
  const index = firstUnanswered(detail);

  return {
    answers: {},
    failures: 0,
    index,
    phase: index >= detail.questions.length ? { kind: "finishReady" } : { kind: "answering" },
  };
}

/** A block opened again can hold answers past the first question without one. */
function advance({
  questions,
  state,
}: Pick<StudyBlockDetail, "questions"> & { state: QuestionBlockState }) {
  const next = questions.findIndex(
    (question, index) => index > state.index && question.answered === null,
  );

  return next === -1
    ? { ...state, index: questions.length, phase: { kind: "finishing" } as const }
    : { ...state, index: next, phase: { kind: "answering" } as const };
}

export function questionBlockReducer({
  questions,
}: Pick<StudyBlockDetail, "questions">): (
  state: QuestionBlockState,
  action: QuestionBlockAction,
) => QuestionBlockState {
  return (state, action) => {
    switch (action.type) {
      case "check":
        return {
          ...state,
          phase: {
            answer: action.answer,
            durationMs: action.durationMs,
            kind: "checking",
            sender: action.sender,
          },
        };
      case "answered":
        return {
          ...state,
          answers: {
            ...state.answers,
            [action.itemId]: {
              answer: action.answer,
              blank: action.feedback.blank,
              isCorrect: action.feedback.isCorrect,
            },
          },
          failures: 0,
          phase: { answer: action.answer, feedback: action.feedback, kind: "feedback" },
        };
      case "next":
        return advance({ questions, state });
      case "alreadyAnswered":
        return { ...state, failures: 0, phase: { kind: "alreadyAnswered" } };
      case "answerFailed":
        return state.phase.kind === "checking"
          ? {
              ...state,
              failures: state.failures + 1,
              phase: { ...state.phase, kind: "answerFailed" },
            }
          : state;
      case "finish":
        return { ...state, phase: { kind: "finishing" } };
      case "finishFailed":
        return { ...state, failures: state.failures + 1, phase: { kind: "finishFailed" } };
      case "finished":
        return { ...state, failures: 0, phase: { kind: "finished", moment: action.moment } };
      case "screenAnswered": {
        const answer = { answer: null, blank: action.blank, isCorrect: action.isCorrect };
        return { ...state, answers: { ...state.answers, [action.itemId]: answer } };
      }
      case "screenUnplayable":
        return { ...state, plainItemId: action.itemId };
      default:
        return state;
    }
  };
}
