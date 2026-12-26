import { type WrittenScreen } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { describe, expect, it } from "vitest";
import { findLongChoices } from "./choice-length";

const LONG =
  "Enquanto a casa da esquerda estiver livre, avance uma casa para a esquerda e pare antes de um bloco";

const cards: WrittenScreen = {
  content: JSON.stringify({
    fields: {
      steps: [
        { id: "left", text: LONG, why: LONG },
        { id: "up", text: "Suba até o bloco", why: LONG },
      ],
    },
  }),
  kind: "activity",
  template: "processOrder",
};

describe(findLongChoices, () => {
  it("finds the card a child can't compare at a glance, and leaves what's read alone", () => {
    const problems = findLongChoices({ language: "pt", screen: cards, stage: "children" });

    expect(problems).toStrictEqual([expect.stringContaining(`"${LONG}"`)]);
  });

  it("leaves lessons for teens and adults as they are", () => {
    expect(findLongChoices({ language: "pt", screen: cards })).toStrictEqual([]);
  });
});
