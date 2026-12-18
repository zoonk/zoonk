import { describe, expect, it } from "vitest";
import { type SituationChoice } from "../steps/contract/simulation-content";
import { goldenSituations } from "./situation-fixtures";
import { fillSituationText, formatSituationValue } from "./situation-readings";
import {
  findSituationCause,
  gradeSituationTwist,
  replaceSituationChoice,
} from "./situation-replay";
import { runSituation } from "./situation-run";

const { atomicLight, parcelamento } = goldenSituations;
const buy = (save: number): SituationChoice => ({ beat: "jan", inputs: { save }, move: "buy" });
const wait: SituationChoice = { beat: "jan", inputs: {}, move: "wait" };

describe(findSituationCause, () => {
  it("claims the move only when swapping it alone for the sound one turns the bite safe", () => {
    expect(findSituationCause(parcelamento, [buy(0)])).toStrictEqual({
      beat: "jan",
      kind: "caused",
      sound: { beat: "jan", inputs: { save: 3000 }, move: "buy" },
    });
  });

  it("a learner who avoided the bite is shown what protected them, not a cause", () => {
    expect(findSituationCause(parcelamento, [wait])).toStrictEqual({
      beat: "jan",
      kind: "protected",
    });
  });

  it("claims no cause when no single swap changes the end", () => {
    const run: SituationChoice[] = [
      { beat: "lamp", inputs: { level: 3 }, move: "blue" },
      { beat: "look", inputs: {}, move: "beam" },
    ];

    const blueStaysQuiet = { ...atomicLight, paths: { ...atomicLight.paths, sound: run } };

    expect(findSituationCause(blueStaysQuiet, run)?.kind).toBe("unproven");
  });
});

describe(replaceSituationChoice, () => {
  it("the way back changes one beat and keeps the rest of the learner's run", () => {
    const learner: SituationChoice[] = [
      { beat: "lamp", inputs: { level: 3 }, move: "red" },
      { beat: "look", inputs: {}, move: "beam" },
    ];

    const now = replaceSituationChoice(atomicLight, learner, {
      beat: "lamp",
      inputs: { level: 3 },
      move: "yellow",
    });

    const result = runSituation(atomicLight, now);

    expect(now[1]).toStrictEqual(learner[1]);
    expect(result.status === "ended" && result.outcome.id).toBe("dimmed");
  });
});

function plan(move: string, level: number, look: string): { choices: SituationChoice[] } {
  return {
    choices: [
      { beat: "lamp", inputs: { level }, move },
      { beat: "look", inputs: {}, move: look },
    ],
  };
}

describe(gradeSituationTwist, () => {
  it("a predict twist reads the run on the twist's facts", () => {
    expect(gradeSituationTwist(parcelamento, "twelve", { optionId: "left" })).toStrictEqual({
      correctOptionId: "left",
      isCorrect: true,
      outcomeId: "closes",
    });

    expect(gradeSituationTwist(parcelamento, "twelve", { optionId: "short" })?.isCorrect).toBe(
      false,
    );

    expect(gradeSituationTwist(parcelamento, "twelve", { optionId: "nope" })).toBeNull();
  });

  it("a plan twist passes every plan that meets its constraint", () => {
    expect(gradeSituationTwist(atomicLight, "blueGas", plan("blue", 1, "aside"))?.isCorrect).toBe(
      true,
    );

    expect(gradeSituationTwist(atomicLight, "blueGas", plan("blue", 3, "beam"))?.isCorrect).toBe(
      true,
    );

    expect(gradeSituationTwist(atomicLight, "blueGas", plan("yellow", 3, "aside"))?.isCorrect).toBe(
      false,
    );

    expect(gradeSituationTwist(atomicLight, "blueGas", { choices: [] })).toBeNull();
  });
});

describe(fillSituationText, () => {
  it("the outcome's words carry the run's own numbers", () => {
    const result = runSituation(parcelamento, [buy(0)]);

    if (result.status !== "ended") {
      throw new Error("Expected the run to end");
    }

    const text = (source: string) =>
      fillSituationText({
        locale: "pt-BR",
        situation: parcelamento,
        state: result.state,
        text: source,
        turn: result.outcomeTurn,
      });

    expect(text(result.outcome.title)).toBe("Março não fecha.");

    expect(text(result.outcome.text)).toBe(
      `Em março você tem ${formatSituationValue(parcelamento.facts[0]!.unit, 5000, "pt-BR")} livres, e a parcela é ${formatSituationValue(parcelamento.facts[0]!.unit, 8000, "pt-BR")}.`,
    );
  });
});
