import { describe, expect, it } from "vitest";
import { type Situation, situationSchema } from "../steps/contract/simulation-content";
import { worldSchema } from "../steps/contract/situation-parts";
import { goldenSituations } from "./situation-fixtures";
import { validateSituation } from "./situation-validate";

type DrawingItem = Extract<Situation["view"], { kind: "drawing" }>["items"][number];

type SituationIssueCode = ReturnType<typeof validateSituation>[number]["code"];

function edited(base: Situation, edit: (draft: Situation) => void): Situation {
  const draft = structuredClone(base);
  edit(draft);
  return draft;
}

function codes(situation: Situation): SituationIssueCode[] {
  return [...new Set(validateSituation(situation).map((issue) => issue.code))];
}

const parcelamento = goldenSituations.parcelamento;
const { atomicLight, casaAbril } = goldenSituations;

describe(validateSituation, () => {
  it("the hand-written situations publish", () => {
    expect(validateSituation(parcelamento)).toStrictEqual([]);
    expect(validateSituation(atomicLight)).toStrictEqual([]);
    expect(validateSituation(casaAbril)).toStrictEqual([]);
  });

  it("proves every record a world may carry in, not only the seed", () => {
    const situation = edited(casaAbril, (draft) => {
      const { start: _, ...record } = draft.records[0]!;
      draft.records[0] = { ...record, maxPending: 1 };

      draft.beats[0]!.moves[0]!.ops.push({
        amount: "-1000",
        count: "2",
        op: "schedule",
        record: "parcela",
      });
    });

    expect(codes(situation)).toContain("pending");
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

  it("refuses a rounding boundary a plan twist's facts reach, as it does the situation's own", () => {
    const situation = edited(parcelamento, (draft) => {
      draft.twists = [
        {
          accept: ["closes"],
          facts: { installment: 8001 },
          id: "pricier",
          kind: "plan",
          prompt: "Outra loja cobra R$ 80,01 por parcela. Faça março fechar.",
        },
      ];

      draft.beats[0]!.moves[0]!.ops[1] = {
        amount: "-installment / 2",
        count: "installments",
        op: "schedule",
        record: "parcela",
      };
    });

    expect(codes(situation)).toContain("rounding");
  });

  it("refuses a rounding boundary a rule's practice case reaches", () => {
    const situation = edited(parcelamento, (draft) => {
      draft.ruleSlots[0] = {
        ...draft.ruleSlots[0]!,
        practice: { ...draft.ruleSlots[0]!.practice, facts: { installment: 8001 } },
      };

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

  it("refuses steps too fine to list, without listing them", () => {
    const fineInput = edited(parcelamento, (draft) => {
      const input = draft.beats[0]!.moves[0]!.inputs[0]!;
      draft.beats[0]!.moves[0]!.inputs[0] = { ...input, max: 10_000_000, min: 0, step: 0.0001 };
    });

    const fineCarry = edited(parcelamento, (draft) => {
      draft.quantities[0] = {
        ...draft.quantities[0]!,
        carry: { max: 10_000_000, min: 0, step: 1 },
      };
    });

    const emptyCarry = edited(fineCarry, (draft) => {
      draft.quantities[1] = { ...draft.quantities[1]!, carry: { max: 0, min: 1, step: 1 } };
    });

    expect(codes(fineInput)).toStrictEqual(["tooManyCombinations"]);
    expect(codes(fineCarry)).toStrictEqual(["tooManyCombinations"]);
    expect(codes(emptyCarry)).toStrictEqual(["shape"]);
  });

  it("refuses an outcome no run reaches", () => {
    const situation = edited(parcelamento, (draft) => {
      draft.outcomes[1] = { ...draft.outcomes[1]!, when: { left: "bought", op: "eq", right: "2" } };
    });

    expect(codes(situation)).toContain("unreachableOutcome");
  });

  it("counts an outcome only a twist's facts reach, so the twist's run gets its own words", () => {
    const situation = edited(parcelamento, (draft) => {
      draft.outcomes.splice(2, 0, {
        ...draft.outcomes[2]!,
        id: "cheaper",
        when: { left: "installment", op: "lt", right: "installmentNow" },
      });

      draft.facts.push({ ...draft.facts[1]!, id: "installmentNow", label: "Parcela de hoje" });
    });

    expect(validateSituation(situation)).toStrictEqual([]);
  });

  it("refuses an outcome that writes its numbers instead of letting the run fill them", () => {
    const situation = edited(parcelamento, (draft) => {
      draft.outcomes[0] = { ...draft.outcomes[0]!, text: "Em {turn} faltam R$ 30." };
    });

    expect(codes(situation)).toStrictEqual(["outcomeNumber"]);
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

  it("refuses a trigger the practice case never plays, since that rule would do nothing", () => {
    const situation = edited(parcelamento, (draft) => {
      draft.ruleSlots[0]!.triggers.unshift({ id: "onWait", label: "esperar", move: "wait" });
    });

    expect(codes(situation)).toStrictEqual(["ruleTriggerIdle"]);
  });

  it("runs a decimal step's last value as a control sets it, never a sum past its max", () => {
    const situation = edited(atomicLight, (draft) => {
      for (const move of draft.beats[0]!.moves) {
        move.inputs[0] = { ...move.inputs[0]!, max: 0.3, min: 0.1, start: 0.1, step: 0.1 };
      }
    });

    expect(codes(situation)).not.toContain("noOutcome");
  });

  it("refuses a rule amount with one value, a control the learner can't move", () => {
    const situation = edited(parcelamento, (draft) => {
      const { input } = draft.ruleSlots[0]!.actions[0]!;
      draft.ruleSlots[0]!.actions[0]!.input = { ...input, max: 3000, min: 3000 };
    });

    expect(codes(situation)).toStrictEqual(["shape"]);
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

  it("a plan twist's moves never show the case's amount for a fact the twist changes", () => {
    const situation = edited(atomicLight, (draft) => {
      draft.beats[0]!.moves[0]!.ops[0] = { op: "set", quantity: "photon", value: "gap - 0.2" };
    });

    expect(codes(situation)).toStrictEqual(["moveLabelNumber"]);
  });

  it("draws a rule's practice case, which the rule screen shows", () => {
    const bar: DrawingItem = {
      height: "20",
      kind: "rectangle",
      width: "max(1, (month + 20000) / 200)",
      x: "10",
      y: "10",
    };

    const practiceOnly: DrawingItem = {
      kind: "text",
      size: "12",
      text: "Outro mês",
      when: { name: "free", values: [11_000] },
      x: "400",
      y: "30",
    };

    const drawn = (items: DrawingItem[]) =>
      edited(parcelamento, (draft) => {
        draft.view = { alt: "Março", items, kind: "drawing" };
      });

    expect(codes(drawn([bar]))).not.toContain("drawing");
    expect(codes(drawn([bar, practiceOnly]))).toContain("drawing");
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

  it("a plan twist never marks a sound end wrong", () => {
    const situation = edited(atomicLight, (draft) => {
      const twist = draft.twists[0]!;

      if (twist.kind === "plan") {
        twist.accept = ["glow"];
      }
    });

    expect(codes(situation)).toStrictEqual(["twistRefusesSound"]);
  });

  it("a plan twist never passes a plan that ends in the bite", () => {
    const situation = edited(casaAbril, (draft) => {
      draft.twists = [
        {
          accept: ["short", "closes"],
          facts: { pizza: 3000 },
          id: "newPizza",
          kind: "plan",
          prompt: "Choose a pizza without going over budget.",
        },
      ];
    });

    expect(codes(situation)).toStrictEqual(["twistAcceptsBite"]);
  });

  it("a plan twist refuses a move the learner can pick but the run can't finish", () => {
    const situation = edited(atomicLight, (draft) => {
      const op = draft.beats[0]!.moves[0]!.ops[1]!;

      if (op.op === "set") {
        op.value = "level * (2.1 - 2.6) / (gap - 2.6)";
      }
    });

    expect(validateSituation(atomicLight)).toStrictEqual([]);
    expect(codes(situation)).toContain("invalidPath");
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

  it("draws every state a screen can show inside the frame, a twist's included", () => {
    const outside = edited(atomicLight, (draft) => {
      if (draft.view.kind === "drawing") {
        draft.view.items.push({ kind: "ellipse", rx: "10", ry: "10", x: "gap * 150", y: "40" });
      }
    });

    const twistOnly = edited(atomicLight, (draft) => {
      if (draft.view.kind === "drawing") {
        draft.view.items.push({ kind: "ellipse", rx: "10", ry: "10", x: "gap * 120", y: "40" });
      }
    });

    expect(codes(outside)).toStrictEqual(["drawing"]);
    expect(codes(twistOnly)).toStrictEqual(["drawing"]);
  });

  it("refuses a drawing that looks the same whether the run bites or not", () => {
    const situation = edited(atomicLight, (draft) => {
      if (draft.view.kind === "drawing") {
        draft.view.items = draft.view.items.filter(
          (item) => item.kind === "rectangle" && !item.when,
        );
      }
    });

    expect(codes(situation)).toStrictEqual(["drawingHidesOutcome"]);
  });
});

describe("a situation's world", () => {
  it("keys a world by its title, so a written id can't merge two worlds", () => {
    expect(worldSchema.parse({ title: "Minha casa" }).id).toBe(parcelamento.world?.id);
    expect(worldSchema.parse({ title: "Café da Manhã!" }).id).toBe("cafeDaManha");

    const copied = situationSchema.parse({
      ...structuredClone(parcelamento),
      world: { id: "minhaCasa", title: "Minha loja" },
    });

    expect(copied.world).toStrictEqual({ id: "minhaLoja", title: "Minha loja" });
  });
});
