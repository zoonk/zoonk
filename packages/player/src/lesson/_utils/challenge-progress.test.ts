import { describe, expect, it } from "vitest";
import { challengeStep } from "../_test-utils/lesson-steps";
import { lessonPlayerReducer } from "../lesson-player-reducer";
import { type LessonPlayerAction, createInitialState } from "../lesson-player-state";
import { getChallengeProgress } from "./challenge-progress";

const step = challengeStep("case");

function play(actions: LessonPlayerAction[]) {
  return actions.reduce(
    (state, action) => lessonPlayerReducer(state, action),
    createInitialState({ hasMap: false, id: "lesson", steps: [step] }),
  );
}

describe(getChallengeProgress, () => {
  it("shows the intro, then the decision on screen with the pick waiting for Confirm", () => {
    expect(getChallengeProgress({ answer: undefined, shown: 0, step })).toStrictEqual({
      stage: "intro",
    });

    const deciding = getChallengeProgress({
      answer: { choiceIds: ["ask"], kind: "challenge" },
      shown: 1,
      step,
    });

    expect(deciding.stage === "deciding" && deciding.pendingChoiceId).toBe("ask");
    expect(deciding.stage === "deciding" && deciding.walk.node.id).toBe("start");
  });

  it("ends when the confirmed picks reach an ending", () => {
    const ended = getChallengeProgress({
      answer: { choiceIds: ["ask", "ship"], kind: "challenge" },
      shown: 3,
      step,
    });

    expect(ended.stage === "ended" && ended.walk.ending.id).toBe("shipped");
  });

  it("ignores a pick that isn't on the decision in view", () => {
    const deciding = getChallengeProgress({
      answer: { choiceIds: ["ship"], kind: "challenge" },
      shown: 1,
      step,
    });

    expect(deciding.stage === "deciding" && deciding.pendingChoiceId).toBeNull();
  });
});

describe("a challenge in the lesson player", () => {
  it("doesn't move on without a pick", () => {
    const state = play([{ type: "continue" }, { type: "continue" }]);

    expect(state.revealed).toStrictEqual({ case: 1 });
    expect(state.phase).toBe("playing");
  });
});
