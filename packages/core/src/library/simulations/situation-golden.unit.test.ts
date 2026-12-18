import { describe, expect, it } from "vitest";
import { caseContentSchema } from "../steps/contract/chapter-case-content";
import { type SituationChoice, type SituationEngine } from "../steps/contract/simulation-content";
import { caseSituation } from "./chapter-case-situation";
import chapterCase from "./golden/chapter-case.json";
import { goldenSituations } from "./situation-fixtures";
import { type SituationRunContext, type SituationRunResult, runSituation } from "./situation-run";

/** A chapter case runs as the situation `caseSituation` derives from it. */
const goldenCases = {
  abTest: caseSituation(
    caseContentSchema.parse({ case: chapterCase, screen: { kind: "case" } }).case,
  ),
};

type GoldenInput = {
  choices: SituationChoice[];
  context?: SituationRunContext;
  name: string;
  situation: keyof typeof goldenSituations;
};

type GoldenCaseInput = { case: keyof typeof goldenCases; choices: SituationChoice[]; name: string };

const pick = (beat: string, move: string): SituationChoice => ({ beat, inputs: {}, move });

const caseInputs: GoldenCaseInput[] = [
  {
    case: "abTest",
    choices: [pick("start", "ask-ai"), pick("report", "explain-plain"), pick("result", "ship")],
    name: "the strong path ships B",
  },
  {
    case: "abTest",
    choices: [pick("start", "launch"), pick("launched", "keep-live")],
    name: "launching on day one ends early: risk stops at 100 and the report never comes",
  },
  {
    case: "abTest",
    choices: [pick("start", "launch"), pick("report", "explain-plain")],
    name: "a beat the path skipped is refused",
  },
  { case: "abTest", choices: [pick("start", "ask-sample")], name: "awaits the report" },
];

const buy = (save: number): SituationChoice => ({ beat: "jan", inputs: { save }, move: "buy" });

const lamp = (move: string, level: number): SituationChoice => ({
  beat: "lamp",
  inputs: { level },
  move,
});

const look = (move: string): SituationChoice => ({ beat: "look", inputs: {}, move });

const saturday = (move: string): SituationChoice => ({ beat: "abr", inputs: {}, move });

const machine = (remaining: number) => ({ amount: -8000, count: 6, record: "parcela", remaining });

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
    name: "the twist: 12x de R$ 40 leaves R$ 10 in março and nine still pending",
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
  {
    choices: [saturday("large")],
    name: "arriving without a world: the seeded installments make the large pizza bite",
    situation: "casaAbril",
  },
  {
    choices: [saturday("large")],
    context: { pending: [], starts: {} },
    name: "a world that never bought the machine has room for the large pizza",
    situation: "casaAbril",
  },
  {
    choices: [saturday("large")],
    context: { pending: [machine(3)], starts: { reserve: 1000 } },
    name: "a carried R$ 10 covers the large pizza next to the carried installments",
    situation: "casaAbril",
  },
  {
    choices: [saturday("medium")],
    context: { pending: [machine(1)], starts: {} },
    name: "the last carried installment ends in abril",
    situation: "casaAbril",
  },
];

function expectedOf(result: SituationRunResult<SituationEngine>) {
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

function goldenChapterCase(input: GoldenCaseInput) {
  const result = runSituation(goldenCases[input.case], input.choices);
  return { ...input, context: {}, expected: expectedOf(result) };
}

describe("golden situation traces", () => {
  it("every platform's reducer must produce this corpus", async () => {
    const corpus = {
      cases: [
        ...inputs.map((input) => goldenCase(input)),
        ...caseInputs.map((input) => goldenChapterCase(input)),
      ],
    };

    await expect(`${JSON.stringify(corpus, null, 2)}\n`).toMatchFileSnapshot(
      "./golden/traces.json",
    );
  });
});
