import { describe, expect, it } from "vitest";
import { type StudyAnswerFeedback, type StudyBlockDetail } from "../session-types";
import {
  type QuestionBlockState,
  createQuestionBlockState,
  questionBlockReducer,
} from "./question-block-state";

function question(itemId: string, answered: { blank: boolean; isCorrect: boolean } | null = null) {
  return {
    answered,
    capsuleKey: null,
    citation: null,
    context: null,
    drill: null,
    entry: null,
    format: "multipleChoice" as const,
    image: null,
    itemId,
    key: null,
    left: null,
    mistakeId: null,
    options: ["A", "B"],
    placement: false,
    question: `Question ${itemId}?`,
    quoted: false,
    right: null,
    select: 1 as const,
    set: null,
    skillId: "skill",
    unit: null,
    visual: null,
  };
}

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
  extra: false,
  fullReview: false,
  id: "block",
  kind: "practice",
  lesson: null,
  lessonId: null,
  maps: null,
  mistakesOnly: false,
  netScored: false,
  oftenTested: false,
  opensInPlayer: false,
  planItemId: null,
  planItemKey: null,
  position: 0,
  practiceNumber: null,
  preparing: false,
  questions: 2,
  refresh: false,
  reinforcement: false,
  screen: "session",
  skip: "offer",
  skipRevision: null,
  status: "active",
  subject: null,
  title: null,
  topics: [],
  waitReason: null,
  weakest: false,
};

function detailWith(questions: ReturnType<typeof question>[]): StudyBlockDetail {
  return { block: BLOCK, hints: true, questions, sayIt: null, trueFalseLabels: "trueFalse" };
}

const feedback: StudyAnswerFeedback = {
  blank: false,
  correctAnswer: { selectedIndex: 0 },
  explanation: "Because.",
  hyperdrive: { level: 2, streak: 3 },
  isCorrect: true,
  mistakeFixed: false,
  pauseSuggested: false,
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

  it("resumes at the say-it once the questions before it are answered", () => {
    const detail = detailWith([question("a", { blank: false, isCorrect: true })]);

    expect(createQuestionBlockState(detail, { answered: false, index: 1 })).toMatchObject({
      index: 1,
      phase: { kind: "answering" },
    });

    expect(createQuestionBlockState(detail, { answered: true, index: 1 }).phase).toStrictEqual({
      kind: "finishReady",
    });
  });
});

describe(questionBlockReducer, () => {
  const reduce = questionBlockReducer(2);

  const start: QuestionBlockState = createQuestionBlockState(
    detailWith([question("a"), question("b")]),
  );

  it("shows the grade after an answer and carries Hyperdrive", () => {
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
    expect(graded.hyperdrive).toBe(2);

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

  it("goes on from the say-it with its answer, to the end when it's last", () => {
    const detail = detailWith([question("a")]);
    const slot = { answered: false, index: 1 };
    const atSayIt = reduce(createQuestionBlockState(detail, slot), { type: "next" });

    expect(atSayIt).toMatchObject({ index: 1, phase: { kind: "answering" } });

    const said = reduce(atSayIt, { isCorrect: false, type: "saidIt" });

    expect(said).toMatchObject({
      index: 2,
      phase: { kind: "finishing" },
      saidIt: { isCorrect: false },
    });
  });

  it.each([
    { durationMs: 30_000, sender: "notSure" },
    { durationMs: 45_000, sender: "check" },
  ] as const)(
    "keeps the question open when an answer couldn't be saved, to send again as $sender sent it after $durationMs ms",
    ({ durationMs, sender }) => {
      const sent = { answer: { dontKnow: true }, durationMs, sender } as const;
      const checking = reduce(start, { ...sent, type: "check" });
      const failed = reduce(checking, { type: "answerFailed" });

      expect(failed.index).toBe(0);
      expect(failed.phase).toStrictEqual({ ...sent, kind: "answerFailed" });
      expect(failed.failures).toBe(1);

      const failedAgain = reduce(reduce(failed, { ...sent, type: "check" }), {
        type: "answerFailed",
      });

      expect(failedAgain.failures).toBe(2);
    },
  );
});
