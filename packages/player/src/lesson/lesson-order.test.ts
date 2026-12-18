import { describe, expect, it } from "vitest";
import {
  checkStep,
  explanationStep,
  stepResult,
  workedExampleStep,
} from "./_test-utils/lesson-steps";
import { getOrderOverride } from "./_utils/lesson-order";
import { lessonPlayerReducer } from "./lesson-player-reducer";
import { getLessonScreen } from "./lesson-player-screen";
import {
  type LessonPlayerAction,
  type LessonPlayerState,
  createInitialState,
  getCurrentStep,
} from "./lesson-player-state";
import { type PlayableLibraryStep } from "./lesson-player-types";

/** A screen at `position`, optionally linked to the decision at `explains`. */
function at(step: PlayableLibraryStep, position: number, explains?: number): PlayableLibraryStep {
  if (explains !== undefined && step.kind === "explanation") {
    return { ...step, content: { ...step.content, explains }, position };
  }

  if (explains !== undefined && step.kind === "workedExample") {
    return { ...step, content: { ...step.content, explains }, position };
  }

  return { ...step, position };
}

/** Context, a decision with two linked explanations, then a check on a fresh case. */
const LESSON = [
  at(explanationStep("context"), 0),
  at(checkStep("decide"), 1),
  at(explanationStep("why"), 2, 1),
  at(workedExampleStep("worked"), 3, 1),
  at(checkStep("check"), 4),
];

function open(order: "explainFirst" | "tryFirst", noticeOwed = false) {
  return createInitialState(
    { hasMap: false, id: "lesson", steps: LESSON },
    { noticeOwed, value: order },
  );
}

function playOn(state: LessonPlayerState, actions: LessonPlayerAction[]): LessonPlayerState {
  return actions.reduce((current, action) => lessonPlayerReducer(current, action), state);
}

const answer = (stepId: string): LessonPlayerAction[] => [
  { answer: { kind: "check", optionId: "right" }, stepId, type: "selectAnswer" },
  { counts: false, result: stepResult(true), stepId, type: "checkResolved" },
];

const NEXT: LessonPlayerAction = { type: "continue" };

/** Continues past every screen until `stepId` is in play, answering checks on the way. */
function continueTo(state: LessonPlayerState, stepId: string): LessonPlayerState {
  const current = getCurrentStep(state);

  if (!current || current.id === stepId) {
    return state;
  }

  const actions =
    current.kind === "check" && state.phase === "playing" ? answer(current.id) : [NEXT];

  return continueTo(playOn(state, actions), stepId);
}

const SWITCH: LessonPlayerAction = { type: "switchOrder" };

describe("the lesson's order", () => {
  it("plays each decision before its explanations, or after them, from the start", () => {
    expect(open("tryFirst").queue).toStrictEqual(["context", "decide", "why", "worked", "check"]);

    expect(open("explainFirst").queue).toStrictEqual([
      "context",
      "why",
      "worked",
      "decide",
      "check",
    ]);
  });

  it("switches both ways from the current screen without counting anything as help", () => {
    const atDecision = playOn(open("tryFirst"), [NEXT]);

    expect(getLessonScreen(atDecision).otherOrder).toBe("explainFirst");

    const explained = playOn(atDecision, [SWITCH]);

    expect([getCurrentStep(explained)?.id, explained.queue]).toStrictEqual([
      "why",
      ["context", "why", "worked", "decide", "check"],
    ]);

    const tried = playOn(explained, [SWITCH]);

    expect([getCurrentStep(tried)?.id, tried.queue]).toStrictEqual([
      "decide",
      ["context", "decide", "why", "worked", "check"],
    ]);

    expect(tried.results).toStrictEqual({});
  });

  it("offers no switch once the decision is behind the learner", () => {
    const answered = playOn(open("tryFirst"), [NEXT, ...answer("decide")]);

    expect(getLessonScreen(answered).otherOrder).toBeNull();
    expect(playOn(answered, [SWITCH]).queue).toStrictEqual(answered.queue);
  });

  it("reports an early switch kept to the end, and nothing else", () => {
    const early = playOn(open("tryFirst"), [NEXT, SWITCH]);

    expect(getOrderOverride(early.order)).toBe("explainFirst");

    const back = playOn(early, [SWITCH]);

    expect(getOrderOverride(back.order)).toBeNull();

    const twoDecisions = createInitialState(
      {
        hasMap: false,
        id: "lesson",
        steps: [...LESSON, at(checkStep("decide2"), 5), at(explanationStep("why2"), 6, 5)],
      },
      { noticeOwed: false, value: "tryFirst" },
    );

    const answered = playOn(twoDecisions, [NEXT, ...answer("decide")]);
    const late = playOn(continueTo(answered, "decide2"), [SWITCH]);

    expect([getCurrentStep(late)?.id, getOrderOverride(late.order)]).toStrictEqual(["why2", null]);

    const kept = playOn(open("explainFirst"), []);

    expect(getOrderOverride(kept.order)).toBeNull();

    const unlinked = createInitialState(
      { hasMap: false, id: "lesson", steps: [checkStep("a"), explanationStep("b")] },
      { noticeOwed: true, value: "explainFirst" },
    );

    expect([unlinked.queue, getOrderOverride(unlinked.order)]).toStrictEqual([
      ["a", "b"],
      undefined,
    ]);

    expect(getLessonScreen(unlinked).orderNotice).toBeNull();
  });

  it("says the app changed the order on the first screen it moves, until the learner switches", () => {
    const opened = open("explainFirst", true);

    expect(getLessonScreen(opened).orderNotice).toBeNull();

    const moved = playOn(opened, [NEXT]);

    expect([getCurrentStep(moved)?.id, getLessonScreen(moved).orderNotice]).toStrictEqual([
      "why",
      "explainFirst",
    ]);

    expect(getLessonScreen(playOn(moved, [SWITCH])).orderNotice).toBeNull();
  });
});
