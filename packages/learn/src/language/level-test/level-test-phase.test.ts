import {
  LANGUAGE_LEVEL_TEST_OFFER,
  type LanguageLevelTestView,
  type LevelTestResult,
} from "@zoonk/core/language/level-test/level-test-contract";
import { describe, expect, it } from "vitest";
import { sendLevelAnswer, toListeningOut, toOpenedLevelTestPhase } from "./level-test-phase";

const ATTEMPT_ID = "0198a6c4-2f6e-7c1a-9b1e-3f2d4c5b6a71";

const OFFER = {
  estimatedMinutes: LANGUAGE_LEVEL_TEST_OFFER.estimatedMinutes,
  total: LANGUAGE_LEVEL_TEST_OFFER.total,
};

const RESULT: LevelTestResult = {
  attemptId: ATTEMPT_ID,
  finishedAt: "2026-11-26T12:00:00.000Z",
  lessonsSkipped: 0,
  levelsSkipped: [],
  ranges: { reading: { high: "B2", low: "B1" } },
};

type Ready = Extract<LanguageLevelTestView, { status: "ready" }>;

function ready(view: Partial<Ready> = {}): Ready {
  return {
    ...OFFER,
    answered: 4,
    canStop: true,
    lastCorrect: null,
    levels: [],
    next: {
      kind: "question",
      question: {
        audio: null,
        audioPending: false,
        id: "listening-1",
        level: "A2",
        options: ["a", "b", "c", "d"],
        passage: "Hola",
        question: "What did you hear?",
        skill: "listening",
      },
    },
    showAlphabetNote: false,
    status: "ready",
    targetLanguage: "es",
    ...view,
  };
}

describe(toOpenedLevelTestPhase, () => {
  it("goes on at the next question of an open test", () => {
    const view = ready({ attemptId: ATTEMPT_ID });

    expect(toOpenedLevelTestPhase({ surface: "plan", view })).toStrictEqual({
      attemptId: ATTEMPT_ID,
      failures: 0,
      kind: "test",
      test: view,
    });
  });

  it("reopens the finished test from setup and Plan without starting a retake", () => {
    const view = ready({ attemptId: ATTEMPT_ID, next: { kind: "done" }, result: RESULT });

    expect(toOpenedLevelTestPhase({ surface: "onboarding", view })).toStrictEqual({
      kind: "result",
      nextTestOutLevel: null,
      result: RESULT,
    });

    expect(toOpenedLevelTestPhase({ surface: "plan", view })).toStrictEqual({
      kind: "result",
      nextTestOutLevel: null,
      offer: OFFER,
      result: RESULT,
    });
  });

  it("resumes a retake even while the previous result is available", () => {
    const view = ready({ attemptId: "new", result: RESULT });

    expect(toOpenedLevelTestPhase({ surface: "plan", view })).toMatchObject({
      attemptId: "new",
      kind: "test",
    });
  });

  it("closes an open test that asks nothing more", () => {
    const view = ready({ attemptId: ATTEMPT_ID, next: { kind: "done" } });

    expect(toOpenedLevelTestPhase({ surface: "plan", view })).toStrictEqual({
      attemptId: ATTEMPT_ID,
      kind: "finish",
    });
  });

  it("waits while an open test's questions are being written", () => {
    const view: LanguageLevelTestView = {
      ...OFFER,
      attemptId: ATTEMPT_ID,
      expectedSeconds: 120,
      showAlphabetNote: false,
      startedAt: null,
      status: "preparing",
    };

    expect(toOpenedLevelTestPhase({ surface: "onboarding", view })).toStrictEqual({
      attemptId: ATTEMPT_ID,
      kind: "waiting",
    });
  });
});

describe(toListeningOut, () => {
  it("skips one question for as long as the recording was never delivered", () => {
    expect(toListeningOut({ hasRecording: false, heard: false, playFailed: false })).toBe("skip");
    expect(toListeningOut({ hasRecording: true, heard: false, playFailed: true })).toBe("skip");
  });

  it("ends the test's listening only for a learner who has a recording to play", () => {
    expect(toListeningOut({ hasRecording: true, heard: false, playFailed: false })).toBe(
      "cantListen",
    );
  });

  it("counts a miss once the message has played to its end", () => {
    expect(toListeningOut({ hasRecording: true, heard: true, playFailed: false })).toBe(
      "notUnderstood",
    );

    expect(toListeningOut({ hasRecording: false, heard: true, playFailed: false })).toBe(
      "notUnderstood",
    );
  });
});

describe(sendLevelAnswer, () => {
  it("resends after a lost reply only while that question is still open", async () => {
    const view = ready({ attemptId: ATTEMPT_ID });
    const sent: string[] = [];

    const actions = {
      answer: async ({ questionId }: { questionId: string }) => {
        sent.push(questionId);
        return null;
      },
      get: async () => view,
    };

    const input = {
      answerIndex: 1,
      attemptId: ATTEMPT_ID,
      durationMs: 1000,
      questionId: "reading-1",
    };

    await expect(sendLevelAnswer({ actions, input, retry: true })).resolves.toBe(view);
    expect(sent).toStrictEqual([]);

    await sendLevelAnswer({ actions, input: { ...input, questionId: "listening-1" }, retry: true });

    expect(sent).toStrictEqual(["listening-1"]);
  });
});
