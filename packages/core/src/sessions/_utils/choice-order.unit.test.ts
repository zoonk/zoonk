import { describe, expect, it } from "vitest";
import {
  showLevelTestOptions,
  toBankAnswer,
} from "../../language/level-test/_utils/level-test-shown-order";
import { showChoices, showLessonChoices } from "./choice-order";
import { showInOrder } from "./shown-order";

const seed = "third:fixture";

describe(showChoices, () => {
  it("matches lesson shortcuts to numbered labels without moving answers in indexed attempts", () => {
    const items = [2, 3, 1].map((number, id) => ({
      id: String(id),
      text: `Versão do cartaz ${number}`,
    }));

    const showing = { items, language: "pt", seed };

    expect(showLessonChoices(showing)).toStrictEqual([items[2], items[0], items[1]]);
    expect(showChoices(showing)).toStrictEqual(showInOrder({ items, seed }));
  });

  it.each([
    ["**Versão 1**", "**Versão 2**"],
    ["Imagem 1.", "Imagem 2."],
    ["Versão A", "Versão B"],
    ["Cartaz 1: data grande", "Cartaz 2: nome grande"],
  ])("keeps shortcuts aligned with %s and %s even with a third answer", (one, two) => {
    const items = [two, "Os dois", one].map((text, id) => ({ id: String(id), text }));

    expect(showLessonChoices({ items, language: "pt", seed })).toStrictEqual([
      items[2],
      items[0],
      items[1],
    ]);
  });

  it.each([
    ["en", ["About $40,000", "About $30,000", "About $80,000", "About $60,000"], [1, 0, 3, 2]],
    ["pt", ["R$ 1.000,25", "−R$ 2,00", "R$ 23,40"], [1, 2, 0]],
    ["en", ["$2 million", "$10,000", "$1.5 million"], [1, 2, 0]],
    ["en", ["10%", "−3%", "2%"], [1, 2, 0]],
    ["en", ["2024-02-29", "2023-12-31", "2024-02-01"], [1, 2, 0]],
    ["pt", ["02/01/2024", "31/12/2023", "01/01/2024"], [1, 2, 0]],
    ["en", ["May 4, 2019", "January 2, 2019", "December 1, 2018"], [2, 1, 0]],
  ] as const)("keeps the answer attached to each value in %s (%j)", (language, texts, order) => {
    const items = texts.map((text, id) => ({ id, text }));

    expect(showChoices({ items, language, seed }).map((option) => option.id)).toStrictEqual(order);
  });

  it("keeps the exact shuffle for mixed units, invalid dates, prose and multi-value answers", () => {
    for (const items of [
      ["€10", "$2", "€3"],
      ["1 kg", "20 g", "2 kg"],
      ["2024-02-30", "2023-01-01", "2025-01-01"],
      ["3 apples and 4 pears", "1 apple", "5 apples"],
      ["1/2", "1/3", "2/3"],
    ]) {
      expect(showChoices({ items, language: "en", seed })).toStrictEqual(
        showInOrder({ items, seed }),
      );
    }
  });

  it("recovers the original multiple picks for both a resumed shuffle and a new test", () => {
    const options = ["3 dólares", "6 dólares", "2 dólares", "1 dólar"];
    const question = { id: "fixture", options };

    const test = { attemptId: "third", goalId: "goal", language: "pt", question };

    expect(showLevelTestOptions({ ...test, sortsOptions: false })).toStrictEqual(
      showInOrder({ items: options, seed: "level-test:third:fixture" }),
    );

    for (const sortsOptions of [false, true]) {
      const showing = { ...test, sortsOptions };
      const shown = showLevelTestOptions(showing);
      const taps = [shown.indexOf("2 dólares"), shown.indexOf("6 dólares")];
      const input = { answerIndex: null, answerIndices: taps, questionId: question.id };

      expect(toBankAnswer({ ...showing, input }).answerIndices).toStrictEqual([2, 1]);
    }
  });
});
