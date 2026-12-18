import { describe, expect, it } from "vitest";
import { type SituationChoice } from "../steps/contract/simulation-content";
import { goldenSituations } from "./situation-fixtures";
import { type SituationRunContext, type SituationRunResult, runSituation } from "./situation-run";

type GoldenInput = {
  choices: SituationChoice[];
  context?: SituationRunContext;
  name: string;
  situation: keyof typeof goldenSituations;
};

const buy = (save: number): SituationChoice => ({ beat: "jan", inputs: { save }, move: "buy" });

const lamp = (move: string, level: number): SituationChoice => ({
  beat: "lamp",
  inputs: { level },
  move,
});

const look = (move: string): SituationChoice => ({ beat: "look", inputs: {}, move });

const inputs: GoldenInput[] = [
  {
    choices: [buy(0)],
    name: "buys in 6x without saving: março falls R$ 30 short",
    situation: "parcelamento",
  },
  {
    choices: [buy(3000)],
    name: "saves R$ 30 in janeiro: março closes at R$ 0",
    situation: "parcelamento",
  },
  {
    choices: [buy(1000)],
    name: "saves R$ 10: março still falls R$ 20 short",
    situation: "parcelamento",
  },
  {
    choices: [{ beat: "jan", inputs: {}, move: "wait" }],
    name: "waits",
    situation: "parcelamento",
  },
  { choices: [], name: "awaits the janeiro decision", situation: "parcelamento" },
  {
    choices: [buy(0)],
    context: { starts: { reserve: 3000 } },
    name: "a carried reserve of R$ 30 covers março",
    situation: "parcelamento",
  },
  {
    choices: [buy(0)],
    context: { rule: { action: "keep", slot: "reserveRule", trigger: "onBuy", value: 3000 } },
    name: "the learner's rule saves R$ 30 when they buy",
    situation: "parcelamento",
  },
  {
    choices: [buy(0)],
    context: { facts: { installment: 4000, installments: 12 } },
    name: "the twist: 12x de R$ 40 leaves R$ 10 in março and six still pending",
    situation: "parcelamento",
  },
  { choices: [buy(500)], name: "an input off its steps is refused", situation: "parcelamento" },
  {
    choices: [buy(0), buy(0)],
    name: "a choice past the last beat is refused",
    situation: "parcelamento",
  },
  {
    choices: [lamp("red", 3), look("aside")],
    name: "bright red: the atoms stay quiet",
    situation: "atomicLight",
  },
  {
    choices: [lamp("yellow", 1), look("aside")],
    name: "dim yellow seen from the side glows",
    situation: "atomicLight",
  },
  {
    choices: [lamp("yellow", 2), look("beam")],
    name: "yellow seen along the beam is dimmer",
    situation: "atomicLight",
  },
  {
    choices: [lamp("blue", 3), look("aside")],
    name: "blue on sodium stays quiet",
    situation: "atomicLight",
  },
  {
    choices: [lamp("blue", 1), look("aside")],
    context: { facts: { gap: 2.6 } },
    name: "the twist: blue on a 2.6 eV gap glows",
    situation: "atomicLight",
  },
  { choices: [lamp("red", 2)], name: "awaits where to look", situation: "atomicLight" },
];

function expectedOf(result: SituationRunResult) {
  if (result.status === "invalid") {
    return { status: result.status };
  }

  if (result.status === "awaiting") {
    return { beat: result.beat.id, status: result.status };
  }

  return {
    changes: result.state.changes,
    outcome: result.outcome.id,
    outcomeTurn: result.outcomeTurn,
    pending: result.state.pending,
    status: result.status,
    trace: result.state.trace,
    values: result.state.values,
  };
}

function goldenCase(input: GoldenInput) {
  const result = runSituation(goldenSituations[input.situation], input.choices, input.context);
  return { ...input, context: input.context ?? {}, expected: expectedOf(result) };
}

describe("golden situation traces", () => {
  it("every platform's reducer must produce this corpus", async () => {
    const corpus = { cases: inputs.map((input) => goldenCase(input)) };

    await expect(`${JSON.stringify(corpus, null, 2)}\n`).toMatchFileSnapshot(
      "./golden/traces.json",
    );
  });

  it("the Parcelamento numbers are the lesson's", () => {
    const result = runSituation(goldenSituations.parcelamento, [buy(0)]);

    const months =
      result.status === "ended" ? result.state.trace.map((turn) => turn.values.month) : [];

    expect(months).toStrictEqual([4000, 2000, -3000, 2000, 1000, 0]);
  });
});
