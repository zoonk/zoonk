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
  | { kind: "finished"; moment: StudyMomentView };

export type QuestionBlockState = {
  answers: Record<string, { answer: StudyQuestionAnswer; blank: boolean; isCorrect: boolean }>;
  failures: number;
  hyperdrive: number;
  index: number;
  phase: QuestionBlockPhase;
  /** The say-it's answer, once given in this run. */
  saidIt: { isCorrect: boolean } | null;
};

/** Where the block's say-it plays among its questions, and whether it was already answered. */
export type SayItSlot = { answered: boolean; index: number };

type QuestionBlockAction =
  | ({ type: "check" } & SentAnswer)
  | { answer: StudyQuestionAnswer; feedback: StudyAnswerFeedback; itemId: string; type: "answered" }
  | { type: "answerFailed" }
  | { type: "alreadyAnswered" }
  | { type: "next" }
  | { type: "finish" }
  | { type: "finishFailed" }
  | { moment: StudyMomentView; type: "finished" }
  | { isCorrect: boolean; type: "saidIt" };

/** The question at a run's position: the say-it's slot holds none, and the questions after it move one on. */
export function getQuestionAt<TQuestion>({
  index,
  questions,
  sayIt,
}: {
  index: number;
  questions: readonly TQuestion[];
  sayIt: SayItSlot | null;
}): TQuestion | null {
  if (sayIt && index === sayIt.index) {
    return null;
  }

  return questions[sayIt && index > sayIt.index ? index - 1 : index] ?? null;
}

export function countSlots(detail: StudyBlockDetail, sayIt: SayItSlot | null): number {
  return detail.questions.length + (sayIt ? 1 : 0);
}

function firstUnanswered(detail: StudyBlockDetail, sayIt: SayItSlot | null): number {
  const total = countSlots(detail, sayIt);

  const index = Array.from({ length: total }, (_, slot) => slot).find((slot) =>
    sayIt?.index === slot
      ? !sayIt.answered
      : getQuestionAt({ index: slot, questions: detail.questions, sayIt })?.answered === null,
  );

  return index ?? total;
}

/** A fully answered block still needs a click before completion can start any AI work. */
export function createQuestionBlockState(
  detail: StudyBlockDetail,
  sayIt: SayItSlot | null = null,
): QuestionBlockState {
  const index = firstUnanswered(detail, sayIt);

  return {
    answers: {},
    failures: 0,
    hyperdrive: 1,
    index,
    phase: index >= countSlots(detail, sayIt) ? { kind: "finishReady" } : { kind: "answering" },
    saidIt: null,
  };
}

function advance({ state, total }: { state: QuestionBlockState; total: number }) {
  const index = state.index + 1;

  return {
    ...state,
    index,
    phase: index >= total ? ({ kind: "finishing" } as const) : ({ kind: "answering" } as const),
  };
}

export function questionBlockReducer(
  total: number,
): (state: QuestionBlockState, action: QuestionBlockAction) => QuestionBlockState {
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
          hyperdrive: action.feedback.hyperdrive.level,
          phase: { answer: action.answer, feedback: action.feedback, kind: "feedback" },
        };
      case "next":
        return advance({ state, total });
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
      case "saidIt":
        return advance({ state: { ...state, saidIt: { isCorrect: action.isCorrect } }, total });
      default:
        return state;
    }
  };
}
