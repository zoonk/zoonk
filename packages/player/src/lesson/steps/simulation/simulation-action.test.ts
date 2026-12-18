import { goldenSituations } from "@zoonk/core/library/simulations/situation-fixtures";
import { type SituationChoice } from "@zoonk/core/library/steps/contract/simulation-content";
import { describe, expect, it } from "vitest";
import { buildLesson } from "../../../preview/preview-lesson";
import { contentStep, explanationStep } from "../../../preview/preview-steps";
import { lessonPlayerReducer } from "../../lesson-player-reducer";
import { createInitialState, getCurrentStep } from "../../lesson-player-state";
import { getSimulationAction } from "./simulation-action";

/**
 * April's pizza, then May and June. Staying home with R$ 10 already put aside skips May, so the run
 * ends on June's move only for a learner whose world carried savings in.
 */
const situation = (() => {
  const draft = structuredClone(goldenSituations.casaAbril);
  const [april] = draft.beats;

  const moves = [
    { decision: "Fica", id: "stay", inputs: [], label: "Ficar", ops: [] },
    { decision: "Sai", id: "out", inputs: [], label: "Sair", ops: [] },
  ];

  draft.beats = [
    {
      ...april!,
      moves: april!.moves.map((move) =>
        move.id === "home"
          ? {
              ...move,
              ops: [
                {
                  beat: "jun",
                  op: "goto" as const,
                  when: { left: "reserve", op: "gte" as const, right: "1000" },
                },
              ],
            }
          : move,
      ),
    },
    { id: "mai", moves, prompt: "Maio.", turn: 1 },
    { id: "jun", moves, prompt: "Junho.", turn: 2 },
  ];

  return draft;
})();

const played: SituationChoice[] = [
  { beat: "abr", inputs: {}, move: "home" },
  { beat: "jun", inputs: {}, move: "stay" },
];

function playedRun(starts: Record<string, number>) {
  const run = contentStep("simulation", { content: { screen: { kind: "run" }, situation } });
  const next = explanationStep({ text: "Junho chegou.", title: "Junho" });

  const state = createInitialState({
    ...buildLesson([run, next]),
    hasMap: false,
    situationContexts: { [situation.id]: { starts } },
  });

  const picked = played.reduce(
    (current, _, index) =>
      lessonPlayerReducer(
        lessonPlayerReducer(current, {
          answer: { choices: played.slice(0, index + 1), kind: "simulation" },
          stepId: run.id,
          type: "selectAnswer",
        }),
        { type: "continue" },
      ),
    state,
  );

  return { picked, run };
}

describe("a situation's run on the learner's carried world", () => {
  it("ends where their savings take it, so Continue moves on", () => {
    const { picked, run } = playedRun({ reserve: 2000 });

    expect(getSimulationAction(picked, run)).toMatchObject({ disabled: false, label: "continue" });
    expect(getCurrentStep(lessonPlayerReducer(picked, { type: "continue" }))?.id).not.toBe(run.id);
  });
});
