import { NOTHING_REACHED } from "@zoonk/core/sessions/reached";
import { describe, expect, it } from "vitest";
import {
  type MistakePracticeSummary,
  type PracticeBatch,
  canPracticeAgain,
  createPracticeState,
  getPracticeScore,
  getPracticeSegments,
  practiceReducer,
} from "./mistake-practice-state";

type PracticeEntry = PracticeBatch["practice"][number];

function entry(
  mistakeId: string,
  drill: Partial<PracticeEntry["drill"]> = {},
  questions = 2,
): PracticeEntry {
  return {
    cause: null,
    drill: { kind: "retry", lesson: null, ...drill },
    ideasFirst: Boolean(drill.lesson),
    lesson: null,
    mistakeId,
    questions: Array.from({ length: questions }, (_, index) => ({
      context: null,
      entry: null,
      format: "multipleChoice" as const,
      image: null,
      itemId: `${mistakeId}-${index}`,
      key: null,
      left: null,
      options: ["Right", "Wrong"],
      question: `Question ${index}?`,
      right: null,
      select: 1 as const,
      set: null,
      skillId: "skill",
      unit: null,
      visual: null,
    })),
    showing: `mistake:${mistakeId}:1`,
    snapshot: { answer: "Wrong", question: "Question 0?" },
    tutorAvailable: true,
  };
}

function batch(practice: PracticeEntry[]) {
  return { practice, progress: [], roundId: "first-round" };
}

const LESSON = { id: "lesson", ideas: ["An idea."], title: "Lesson" };

function graded(answerId: string, fixed = false) {
  return {
    answerId,
    correctAnswer: { selectedIndex: 0 },
    explanation: null,
    fixed,
    fixedMistakeIds: fixed ? [answerId] : [],
    isCorrect: true,
    lessonResult: null,
    mistakeStatus: fixed ? ("fixed" as const) : ("open" as const),
    reached: NOTHING_REACHED,
    requiresLaterDay: false,
    trap: null,
    workedSteps: [],
  };
}

const COMPLETION_ID = "2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4aff";

const SUMMARY: MistakePracticeSummary = {
  brainPower: 20,
  ceremony: null,
  certificates: [],
  correct: 2,
  hasMorePractice: false,
  missionMoment: null,
  onboardingMissions: null,
  reached: NOTHING_REACHED,
  seconds: 60,
  story: { beats: [], completionId: COMPLETION_ID, version: 1 as const },
  total: 2,
};

describe(createPracticeState, () => {
  it("opens a content gap on its idea, before its first question", () => {
    const practice = [entry("gap", { kind: "reteach", lesson: LESSON })];

    expect(createPracticeState(batch(practice)).phase).toStrictEqual({ kind: "idea" });
  });

  it("asks straight away when a gap's lesson is gone", () => {
    const practice = [entry("gap", { kind: "reteach", lesson: null })];

    expect(createPracticeState(batch(practice)).phase).toStrictEqual({
      kind: "answering",
      selected: null,
    });
  });

  it("ends at once through its finish without mistakes, so a day's empty block completes", () => {
    expect(createPracticeState(batch([])).phase).toStrictEqual({ kind: "ending" });
  });
});

describe(practiceReducer, () => {
  it("keeps every answer's id, then moves on", () => {
    const practice = [
      entry("gap", { kind: "reteach", lesson: LESSON }),
      entry("misread", { kind: "readCarefully" }, 1),
    ];

    const reduce = practiceReducer;
    const answer = { selectedIndex: 0 };

    const played = [
      { type: "start" },
      { answer, durationMs: 4000, sender: "check", type: "check" },
      { feedback: graded("a1", true), type: "answered" },
      { type: "next" },
      { answer, durationMs: 4000, sender: "check", type: "check" },
      { feedback: graded("a2", true), type: "answered" },
      { type: "next" },
    ] as const;

    const state = played.reduce(
      (current, action) => reduce(current, action),
      createPracticeState(batch(practice)),
    );

    expect(state).toMatchObject({
      answerIds: ["a1", "a2"],
      index: 2,
      phase: { kind: "answering", selected: null },
    });

    expect(reduce(state, { type: "next" }).phase).toStrictEqual({ kind: "ending" });
  });

  it("keeps an answer that failed to save, with its time, when the same pick is made again", () => {
    const failed = [
      { answer: { isTrue: true }, durationMs: 30_000, sender: "check", type: "check" },
      { type: "answerFailed" },
    ] as const;

    const state = failed.reduce(
      (current, action) => practiceReducer(current, action),
      createPracticeState(batch([entry("retry")])),
    );

    expect(practiceReducer(state, { answer: { isTrue: true }, type: "select" })).toBe(state);

    expect(
      practiceReducer(state, { answer: { isTrue: false }, type: "select" }).phase,
    ).toStrictEqual({ kind: "answering", selected: { isTrue: false } });
  });

  it("keeps the answer ids when a later answer reopens a mistake", () => {
    const initial = createPracticeState(batch([entry("trap")]));

    const checked = practiceReducer(initial, {
      answer: { selectedIndex: 0 },
      durationMs: 4000,
      sender: "check",
      type: "check",
    });

    const fixed = practiceReducer(checked, { feedback: graded("a1", true), type: "answered" });

    const checkedUnknown = practiceReducer(practiceReducer(fixed, { type: "next" }), {
      answer: { dontKnow: true },
      durationMs: 4000,
      sender: "notSure",
      type: "check",
    });

    const unknown = practiceReducer(checkedUnknown, {
      feedback: { ...graded("a2"), isCorrect: false },
      type: "answered",
    });

    expect(unknown.answerIds).toStrictEqual(["a1", "a2"]);
  });

  it.each(["notSure", "check"] as const)(
    "sends the failed answer again as %s sent it",
    (sender) => {
      const practice = [entry("retry")];
      const reduce = practiceReducer;

      const checking = reduce(createPracticeState(batch(practice)), {
        answer: { dontKnow: true },
        durationMs: 45_000,
        sender,
        type: "check",
      });

      const failed = reduce(checking, { type: "answerFailed" });

      expect(failed.phase).toStrictEqual({
        answer: { dontKnow: true },
        durationMs: 45_000,
        kind: "answerFailed",
        sender,
      });

      const retrying = reduce(failed, { type: "retry" });

      expect(retrying.phase).toStrictEqual(checking.phase);

      expect([failed.failures, reduce(retrying, { type: "answerFailed" }).failures]).toStrictEqual([
        1, 2,
      ]);
    },
  );
});

describe(canPracticeAgain, () => {
  const practice = [entry("first", {}, 1), entry("second", {}, 1)];
  const answer = { selectedIndex: 0 };

  const answered = (mistakeId: string, fixed: boolean) =>
    [
      { answer, durationMs: 4000, sender: "check", type: "check" },
      { feedback: graded(`${mistakeId}-answer`, fixed), type: "answered" },
      { type: "next" },
    ] as const;

  const end = (hasMorePractice: boolean, ...actions: ReturnType<typeof answered>[number][]) =>
    practiceReducer(
      actions.reduce(
        (current, action) => practiceReducer(current, action),
        createPracticeState(batch(practice)),
      ),
      { summary: { ...SUMMARY, hasMorePractice }, type: "ended" },
    );

  it("offers a fresh batch only while the finish says an earlier miss is still open", () => {
    const unfixed = [...answered("first", true), ...answered("second", false)];

    expect(canPracticeAgain(end(true, ...unfixed))).toBe(true);
    expect(canPracticeAgain(end(false, ...unfixed))).toBe(false);
  });

  it("scores the run from its own answers and the mistakes they fixed, whatever the finish counted", () => {
    const ended = end(false, ...answered("first", true), ...answered("second", false));

    expect(getPracticeScore(ended)).toStrictEqual({ answered: 2, correct: 2, fixed: 1 });
  });

  it("restores a round started elsewhere without replaying its lesson or counting disputed answers", () => {
    const next = { ...entry("gap", { kind: "reteach", lesson: LESSON }, 1), ideasFirst: false };

    const state = practiceReducer(end(true, ...answered("first", true)), {
      practice: [next],
      progress: [
        { answerId: "first", disputed: false, fixed: 1, verdict: "right" },
        { answerId: "take", disputed: true, fixed: 0, verdict: "read" },
        { answerId: null, disputed: false, fixed: 0, verdict: "read" },
      ],
      roundId: "another",
      type: "loaded",
    });

    expect(state.phase.kind).toBe("answering");
    expect(state.index).toBe(3);
    expect(state.answerIds).toStrictEqual(["first", "take"]);
    expect(getPracticeSegments(state)).toStrictEqual(["right", "read", "read", "current"]);
    expect(getPracticeScore(state)).toStrictEqual({ answered: 1, correct: 1, fixed: 1 });
  });

  it("starts the fresh batch it's given", () => {
    const fresh = [entry("third", {}, 1)];

    const again = practiceReducer(end(true, ...answered("first", true)), {
      ...batch(fresh),
      type: "loaded",
    });

    expect(again).toStrictEqual(createPracticeState(batch(fresh)));
  });
});

describe("a finish that didn't go through", () => {
  it("holds the run until a retry's finish ends it", () => {
    const ending = createPracticeState(batch([]));
    const failed = practiceReducer(ending, { type: "finishFailed" });

    expect(failed.phase).toStrictEqual({ kind: "finishFailed" });
    expect(failed.failures).toBe(1);

    const retried = practiceReducer(failed, { type: "end" });

    expect(retried.phase).toStrictEqual({ kind: "ending" });

    expect(practiceReducer(retried, { summary: SUMMARY, type: "ended" }).phase).toStrictEqual({
      kind: "ended",
      summary: SUMMARY,
    });
  });
});
