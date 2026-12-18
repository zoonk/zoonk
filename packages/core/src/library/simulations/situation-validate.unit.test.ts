import { describe, expect, it } from "vitest";
import { type Situation, situationSchema } from "../steps/contract/simulation-content";
import { goldenSituations } from "./situation-fixtures";
import { roundHalfEven } from "./situation-run";
import { type SituationIssueCode, validateSituation } from "./situation-validate";

function edited(base: Situation, edit: (draft: Situation) => void): Situation {
  const draft = structuredClone(base);
  edit(draft);
  return draft;
}

function codes(situation: Situation): SituationIssueCode[] {
  return [...new Set(validateSituation(situation).map((issue) => issue.code))];
}

const parcelamento = goldenSituations.parcelamento;
const atomicLight = goldenSituations.atomicLight;

describe(validateSituation, () => {
  it("the hand-written situations publish", () => {
    expect(validateSituation(parcelamento)).toStrictEqual([]);
    expect(validateSituation(atomicLight)).toStrictEqual([]);
  });

  it("refuses an amount at a rounding boundary, where two devices could round apart", () => {
    const situation = edited(parcelamento, (draft) => {
      draft.facts[1] = { ...draft.facts[1]!, value: 8001 };

      draft.beats[0]!.moves[0]!.ops[1] = {
        amount: "-installment / 2",
        count: "installments",
        op: "schedule",
        record: "parcela",
      };
    });

    expect(codes(situation)).toContain("rounding");
  });

  it("refuses a real compared inside the margin", () => {
    const situation = edited(atomicLight, (draft) => {
      draft.eachTurn.end[0] = {
        ...draft.eachTurn.end[0]!,
        when: { left: "photon", op: "lte", right: "2.1" },
      } as never;
    });

    expect(codes(situation)).toContain("margin");
  });

  it("refuses a run below a floor", () => {
    const situation = edited(parcelamento, (draft) => {
      draft.quantities[0] = { ...draft.quantities[0]!, min: -2000 };
    });

    expect(codes(situation)).toContain("bounds");
  });

  it("refuses a situation over the combination budget instead of sampling it", () => {
    const situation = edited(parcelamento, (draft) => {
      draft.beats[0]!.moves[0]!.inputs[0] = {
        ...draft.beats[0]!.moves[0]!.inputs[0]!,
        max: 6000,
        step: 1,
      };
    });

    expect(codes(situation)).toStrictEqual(["tooManyCombinations"]);
  });

  it("refuses an outcome no run reaches", () => {
    const situation = edited(parcelamento, (draft) => {
      draft.outcomes[1] = { ...draft.outcomes[1]!, when: { left: "bought", op: "eq", right: "2" } };
    });

    expect(codes(situation)).toContain("unreachableOutcome");
  });

  it("refuses paths that don't teach: tempting must bite, sound mustn't, tagged moves must decide", () => {
    const swapped = edited(parcelamento, (draft) => {
      draft.paths = {
        sound: [{ beat: "jan", inputs: { save: 0 }, move: "buy" }],
        tempting: [{ beat: "jan", inputs: { save: 3000 }, move: "buy", tagged: true }],
      };
    });

    expect(codes(swapped)).toStrictEqual(
      expect.arrayContaining(["temptingMissesBite", "soundReachesBite"]),
    );

    const weakFlip = edited(atomicLight, (draft) => {
      draft.paths.sound[0] = { beat: "lamp", inputs: { level: 1 }, move: "blue" };
      draft.paths.sound[1] = { beat: "look", inputs: {}, move: "aside" };
    });

    expect(codes(weakFlip)).toStrictEqual(
      expect.arrayContaining(["soundReachesBite", "taggedFlipKeepsBite"]),
    );
  });

  it("refuses a rule that protects nothing on its practice case", () => {
    const situation = edited(parcelamento, (draft) => {
      draft.ruleSlots[0]!.practice.facts = {
        free: [12_000, 12_000, 12_000, 12_000, 12_000, 12_000],
      };
    });

    expect(codes(situation)).toContain("ruleProtectsNothing");
  });

  it("a predict twist needs exactly one option holding the run's value", () => {
    const situation = edited(parcelamento, (draft) => {
      const twist = draft.twists[0]!;

      if (twist.kind === "predict") {
        twist.options[1] = { ...twist.options[1]!, value: 1000 };
      }
    });

    expect(codes(situation)).toContain("twistAnswer");
  });

  it("a plan twist must fail some plans", () => {
    const situation = edited(atomicLight, (draft) => {
      const twist = draft.twists[0]!;

      if (twist.kind === "plan") {
        twist.accept = ["quiet", "glow", "dimmed"];
      }
    });

    expect(codes(situation)).toContain("twistTrivial");
  });

  it("the schema refuses unknown names and backward jumps", () => {
    const unknownName = edited(parcelamento, (draft) => {
      draft.eachTurn.start[0] = { op: "set", quantity: "month", value: "salary" };
    });

    const reserved = edited(parcelamento, (draft) => {
      draft.facts[0] = { ...draft.facts[0]!, id: "min" };
    });

    expect(situationSchema.safeParse(unknownName).success).toBe(false);
    expect(situationSchema.safeParse(reserved).success).toBe(false);
  });
});

describe(roundHalfEven, () => {
  it("rounds halves to the even neighbor", () => {
    expect(
      [0.5, 1.5, 2.5, -0.5, -1.5, -2.5, 2.4999, 2.5001].map((value) => roundHalfEven(value)),
    ).toStrictEqual([0, 2, 2, 0, -2, -2, 2, 3]);
  });
});
