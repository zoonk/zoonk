import { describe, expect, it } from "vitest";
import { caseStep } from "../_test-utils/lesson-steps";
import { lessonPlayerReducer } from "../lesson-player-reducer";
import { type LessonPlayerAction, createInitialState } from "../lesson-player-state";
import { getCaseScreenProgress, isCaseStep } from "./case-progress";

const built = caseStep("case");

if (!isCaseStep(built)) {
  throw new Error("Expected a case screen");
}

const step = built;
const pick = (beat: string, move: string) => ({ beat, inputs: {}, move });

function play(actions: LessonPlayerAction[]) {
  return actions.reduce(
    (state, action) => lessonPlayerReducer(state, action),
    createInitialState({ hasMap: false, id: "lesson", steps: [step] }),
  );
}

describe(getCaseScreenProgress, () => {
  it("shows the intro, then the decision on screen with the pick waiting for Confirm", () => {
    expect(getCaseScreenProgress({ answer: undefined, shown: 0, step })).toStrictEqual({
      stage: "intro",
    });

    const deciding = getCaseScreenProgress({
      answer: { choices: [pick("start", "ask")], kind: "simulation" },
      shown: 1,
      step,
    });

    expect(deciding.stage === "deciding" && deciding.pendingMoveId).toBe("ask");
    expect(deciding.stage === "deciding" && deciding.beat.id).toBe("start");
  });

  it("ends when the confirmed picks reach an ending", () => {
    const ended = getCaseScreenProgress({
      answer: { choices: [pick("start", "ask"), pick("ship-it", "ship")], kind: "simulation" },
      shown: 3,
      step,
    });

    expect(ended.stage === "ended" && ended.outcome.id).toBe("shipped");
  });

  it("ignores a pick that isn't on the decision in view", () => {
    const deciding = getCaseScreenProgress({
      answer: { choices: [pick("ship-it", "ship")], kind: "simulation" },
      shown: 1,
      step,
    });

    expect(deciding.stage === "deciding" && deciding.pendingMoveId).toBeNull();
  });
});

describe("a case in the lesson player", () => {
  it("doesn't move on without a pick", () => {
    const state = play([{ type: "continue" }, { type: "continue" }]);

    expect(state.revealed).toStrictEqual({ case: 1 });
    expect(state.phase).toBe("playing");
  });
});
