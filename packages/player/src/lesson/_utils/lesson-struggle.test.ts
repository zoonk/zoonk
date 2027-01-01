import bikeGears from "@zoonk/core/fixtures/drawn-lessons/marchas-da-bicicleta.json";
import { describe, expect, it } from "vitest";
import { drawnLesson } from "../../preview/preview-drawn-lessons";
import { answerCheck, checkStep, stepResult } from "../_test-utils/lesson-steps";
import { lessonPlayerReducer } from "../lesson-player-reducer";
import { type LessonPlayerAction, createInitialState } from "../lesson-player-state";
import { type PlayableLibraryStep } from "../lesson-player-types";
import { getDrawnPlay, isDrawnBoard } from "./drawn-steps";
import { isStruggling } from "./lesson-struggle";

const { steps } = drawnLesson(bikeGears);

function getStep(isIt: (step: PlayableLibraryStep) => boolean): PlayableLibraryStep {
  const step = steps.find((candidate) => isIt(candidate));

  if (!step) {
    throw new Error("The drawn lesson has no such screen");
  }

  return step;
}

const drawnTry = getStep((step) => getDrawnPlay(step)?.kind === "try");
const board = getStep((step) => isDrawnBoard(step));

function play(screens: PlayableLibraryStep[], actions: LessonPlayerAction[]) {
  return actions.reduce(
    (state, action) => lessonPlayerReducer(state, action),
    createInitialState({ hasMap: false, id: "lesson", steps: screens, targetLanguage: null }),
  );
}

function answerBoard(pairs: Record<string, string>): LessonPlayerAction[] {
  return [
    {
      answer: { answer: { kind: "assignment", pairs }, kind: "activity" },
      stepId: board.id,
      type: "selectAnswer",
    },
    { counts: true, result: stepResult(false), stepId: board.id, type: "checkResolved" },
  ];
}

describe(isStruggling, () => {
  it("offers help on a drawing after its second missed try, until a try works", () => {
    const miss = { stepId: drawnTry.id, type: "drawnPlayed", works: false } as const;
    const screens = [drawnTry, checkStep("next")];

    expect(isStruggling(play(screens, [miss]))).toBe(false);
    expect(isStruggling(play(screens, [miss, miss]))).toBe(true);

    const worked = [miss, miss, { stepId: drawnTry.id, type: "drawnPlayed", works: true } as const];

    expect(isStruggling(play(screens, worked))).toBe(false);

    const nextMissed = [...worked, { type: "continue" } as const, ...answerCheck("next", false)];

    expect(isStruggling(play(screens, nextMissed))).toBe(false);
  });

  it("counts each situation put in the wrong place first on a drawn lesson's last question", () => {
    const right = {
      "situation-1": "ending-3",
      "situation-2": "ending-1",
      "situation-3": "ending-3",
      "situation-4": "ending-2",
    };

    expect(isStruggling(play([board], answerBoard({ ...right, "situation-1": "ending-1" })))).toBe(
      false,
    );

    const twoWrong = { ...right, "situation-1": "ending-1", "situation-4": "ending-3" };

    expect(isStruggling(play([board], answerBoard(twoWrong)))).toBe(true);
  });
});
