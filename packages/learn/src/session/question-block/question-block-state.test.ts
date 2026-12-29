import { describe, expect, it } from "vitest";
import { question } from "../_test-utils/question";
import { type StudyAnswerFeedback, type StudyBlockDetail } from "../session-types";
import {
  type QuestionBlockState,
  createQuestionBlockState,
  questionBlockReducer,
} from "./question-block-state";

const BLOCK: StudyBlockDetail["block"] = {
  answered: 0,
  areaId: null,
  areas: [],
  brainPower: 0,
  canDo: null,
  canTestOut: false,
  capsules: [],
  chapterId: null,
  checkpoint: null,
  estimatedBrainPower: 10,
  estimatedMinutes: 4,
  fullReview: false,
  goalConnection: null,
  id: "block",
  kind: "practice",
  lesson: null,
  lessonId: null,
  maps: null,
  mistakesOnly: false,
  netScored: false,
  oftenTested: false,
  opensInPlayer: false,
  patternId: null,
  planItemId: null,
  planItemKey: null,
  position: 0,
  questions: 2,
  refresh: false,
  reinforcement: false,
  returning: null,
  screen: "session",
  status: "active",
  subject: null,
  title: null,
  topics: [],
};

function detailWith(questions: ReturnType<typeof question>[]): StudyBlockDetail {
  return { block: BLOCK, hints: true, questions, trueFalseLabels: "trueFalse" };
}

const feedback: StudyAnswerFeedback = {
  blank: false,
  correctAnswer: { selectedIndex: 0 },
  explanation: "Because.",
  hyperdrive: { level: 2, streak: 3 },
  isCorrect: true,
  mistakeFixed: false,
  reinforcementLessons: null,
  savedToNotebook: false,
  transcript: null,
  trap: null,
  workedSteps: [],
};

describe(createQuestionBlockState, () => {
  it("resumes at the first question not answered yet", () => {
    const state = createQuestionBlockState(
      detailWith([question("a", { blank: false, isCorrect: true }), question("b"), question("c")]),
    );

    expect(state.index).toBe(1);
    expect(state.phase).toStrictEqual({ kind: "answering" });
  });

  it("waits for an explicit finish when reopening a fully answered block", () => {
    const state = createQuestionBlockState(
      detailWith([
        question("a", { blank: false, isCorrect: true }),
        question("b", { blank: false, isCorrect: false }),
      ]),
    );

    expect(state.phase).toStrictEqual({ kind: "finishReady" });
  });
});

describe(questionBlockReducer, () => {
  const detail = detailWith([question("a"), question("b")]);
  const reduce = questionBlockReducer(detail);
  const start: QuestionBlockState = createQuestionBlockState(detail);

  it("shows the grade after an answer", () => {
    const checking = reduce(start, {
      answer: { selectedIndex: 0 },
      durationMs: 4000,
      sender: "check",
      type: "check",
    });

    const graded = reduce(checking, {
      answer: { selectedIndex: 0 },
      feedback,
      itemId: "a",
      type: "answered",
    });

    expect(graded.phase).toMatchObject({ kind: "feedback" });

    expect(graded.answers).toStrictEqual({
      a: { answer: { selectedIndex: 0 }, blank: false, isCorrect: true },
    });
  });

  it("moves to the next question, and to the end after the last one", () => {
    const second = reduce(start, { type: "next" });

    expect(second).toMatchObject({ index: 1, phase: { kind: "answering" } });

    const end = reduce(second, { type: "next" });

    expect(end).toMatchObject({ index: 2, phase: { kind: "finishing" } });
  });

  it("goes past what was answered before when an earlier question is open again", () => {
    const answered = { blank: false, isCorrect: true };
    const reopened = detailWith([question("a"), question("b", answered), question("c")]);

    const next = questionBlockReducer(reopened)(createQuestionBlockState(reopened), {
      type: "next",
    });

    expect(next).toMatchObject({ index: 2, phase: { kind: "answering" } });
  });

  it("keeps the question open when an answer couldn't be saved, to send again as it was first sent", () => {
    const sent = { answer: { dontKnow: true }, durationMs: 45_000, sender: "check" } as const;
    const checking = reduce(start, { ...sent, type: "check" });
    const failed = reduce(checking, { type: "answerFailed" });

    expect(failed.index).toBe(0);
    expect(failed.phase).toStrictEqual({ ...sent, kind: "answerFailed" });
    expect(failed.failures).toBe(1);

    const failedAgain = reduce(reduce(failed, { ...sent, type: "check" }), {
      type: "answerFailed",
    });

    expect(failedAgain.failures).toBe(2);
  });
});
