import { describe, expect, it } from "vitest";
import { challengeStep, stepResult } from "../_test-utils/lesson-steps";
import { lessonPlayerReducer } from "../lesson-player-reducer";
import { getLessonScreen } from "../lesson-player-screen";
import {
  type LessonPlayerAction,
  type LessonPlayerState,
  createInitialState,
} from "../lesson-player-state";
import { type LessonRunAnswers } from "../lesson-player-types";
import { getChallengeScreenIn, getChallengeSegments } from "./challenge-progress";

const step = challengeStep("case");

const START = { type: "continue" } as const;
const CONTINUE = { type: "continue" } as const;
const BACK = { direction: "prev", type: "navigate" } as const;

function pick(choiceIds: string[]): LessonPlayerAction {
  return { answer: { choiceIds, kind: "challenge" }, stepId: "case", type: "selectAnswer" };
}

function initial() {
  return createInitialState({ hasMap: false, id: "lesson", steps: [step] });
}

function playOn(state: LessonPlayerState, actions: LessonPlayerAction[]) {
  return actions.reduce((current, action) => lessonPlayerReducer(current, action), state);
}

function play(actions: LessonPlayerAction[]) {
  return playOn(initial(), actions);
}

function screenOf(state: LessonPlayerState) {
  return getChallengeScreenIn(state, step);
}

function resumed({
  answers = [],
  choiceIds,
}: {
  answers?: LessonRunAnswers;
  choiceIds?: string[];
}) {
  return play([
    {
      answers,
      held: [],
      hyperdrive: { knownStepIds: [], streak: 0 },
      place: choiceIds && {
        atMap: false,
        challenges: [{ choiceIds, stepId: "case" }],
        examples: [],
        guesses: [],
        missing: [],
        samples: [],
        stepId: "case",
      },
      replay: false,
      runId: "run",
      saved: false,
      startedAt: new Date().toISOString(),
      type: "runStarted",
    },
  ]);
}

function scored(choiceIds: string[]): LessonRunAnswers {
  return [
    {
      answer: { choiceIds, kind: "challenge" },
      answeredAt: new Date().toISOString(),
      isCorrect: true,
      result: stepResult(true),
      stepId: "case",
    },
  ];
}

describe("a case in the lesson player", () => {
  it("shows what the pick caused before the next decision", () => {
    const result = play([START, pick(["check"]), CONTINUE]);

    expect(screenOf(result)).toMatchObject({
      stage: "result",
      step: { choice: { id: "check", replies: [{ text: "It looks safe." }] } },
    });

    expect(getChallengeSegments(result, step)).toStrictEqual(["right", "ahead"]);

    const next = playOn(result, [CONTINUE]);

    expect(screenOf(next)).toMatchObject({ stage: "decide", walk: { node: { id: "ship-it" } } });
  });

  it("doesn't check a decision without a pick", () => {
    const state = play([START, CONTINUE]);

    expect(screenOf(state).stage).toBe("decide");
    expect(getLessonScreen(state).primary).toMatchObject({ disabled: true, label: "check" });
  });

  it("goes back over a checked decision with its pick locked, and on again without a check", () => {
    const result = play([START, pick(["check"]), CONTINUE]);
    const back = playOn(result, [BACK]);

    expect(screenOf(back)).toMatchObject({
      locked: true,
      pendingChoiceId: "check",
      stage: "decide",
    });

    expect(getLessonScreen(back).primary).toMatchObject({ action: "continue", label: "continue" });

    const again = playOn(back, [CONTINUE]);

    expect(screenOf(again)).toMatchObject({ stage: "result", step: { choice: { id: "check" } } });
    expect(again.revealed).toStrictEqual(result.revealed);
    expect(again.answers).toStrictEqual(result.answers);
  });

  it("keeps a pick not yet checked when the learner goes back", () => {
    const picked = play([START, pick(["check"]), CONTINUE, CONTINUE, pick(["check", "ship"])]);
    const returned = playOn(picked, [BACK, CONTINUE]);

    expect(screenOf(returned)).toMatchObject({ pendingChoiceId: "ship", stage: "decide" });
    expect(getLessonScreen(returned).primary).toMatchObject({ disabled: false, label: "check" });
  });

  it("checks the whole path with the last result's Continue, then shows the ending", () => {
    const last = play([
      START,
      pick(["check"]),
      CONTINUE,
      CONTINUE,
      pick(["check", "ship"]),
      CONTINUE,
    ]);

    expect(getLessonScreen(last).primary).toMatchObject({ action: "check", label: "continue" });

    const ended = playOn(last, [
      { counts: true, result: stepResult(true), stepId: "case", type: "checkResolved" },
    ]);

    expect(screenOf(ended)).toMatchObject({
      panels: [{ metrics: [{ label: "Errors", value: "0" }] }],
      stage: "ending",
      walk: { ending: { id: "shipped" } },
    });

    expect(screenOf(playOn(ended, [BACK]))).toMatchObject({ isLast: true, stage: "result" });
  });

  it("opens again on the last result a learner saw, or the first decision before any check", () => {
    expect(screenOf(resumed({ choiceIds: ["check"] }))).toMatchObject({
      stage: "result",
      step: { choice: { id: "check" } },
    });

    expect(screenOf(resumed({ choiceIds: [] }))).toMatchObject({
      stage: "decide",
      walk: { node: { id: "start" } },
    });
  });

  it("opens a checked case on its ending, and on its intro once its path no longer walks", () => {
    expect(screenOf(resumed({ answers: scored(["check", "ship"]) })).stage).toBe("ending");
    expect(screenOf(resumed({ answers: scored(["check", "gone"]) })).stage).toBe("intro");
    expect(screenOf(resumed({ choiceIds: ["gone"] })).stage).toBe("intro");
  });
});
