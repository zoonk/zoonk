import { type GeneratedMathProblem } from "@zoonk/ai/tasks/items/item-schemas";
import { parseLocalizedNumber } from "@zoonk/utils/localized-number";
import { describe, expect, it } from "vitest";
import { gradeMathAnswer, toMathQuestionView } from "../../learner/_utils/math-items";
import { toMathCheckContent } from "../steps/_utils/math-check-content";
import { ANY_NUMBER } from "./_utils/numeric-entry";
import { checkMathAnswer, withRecordedNumbers } from "./item-math";

const solution = "9e-5*q1*q2/(distance*distance)";

const math: GeneratedMathProblem = {
  answer: 0.00006,
  commonMistakes: [
    {
      expression: "9e-5*q1*q2/distance",
      misconception: "Não elevar a distância ao quadrado",
      reason: "Dividir só por {distance} dá {result} N.",
    },
  ],
  solution,
  steps: [{ expression: solution, text: "A intensidade é {result} N." }],
  tolerance: { kind: "absolute", value: 0 },
  unit: "N",
  variables: Object.entries({ distance: 3, q1: 3, q2: 2 }).map(([name, value]) => ({
    max: 8,
    min: 1,
    name,
    step: 1,
    unit: null,
    value,
  })),
};

const question = "Qual é a força entre {q1} e {q2} a uma distância de {distance}?";

const item = {
  content: { context: null, entry: ANY_NUMBER, math, otherSolutions: [], question },
  format: "numeric" as const,
  id: "item",
  language: "pt",
  skillId: "skill",
};

describe("numeric feedback", () => {
  it.each([
    { distance: 3, q1: 3, q2: 2 },
    { distance: 8, q1: 1, q2: 1 },
    { distance: 7, q1: 5, q2: 3 },
    { distance: 1, q1: 8, q2: 8 },
  ])("teaches an accepted answer for $q1, $q2, $distance", (values) => {
    const version = withRecordedNumbers({ language: "pt", math, question, values });

    if (!version) {
      throw new Error("Missing draw");
    }

    const feedback = gradeMathAnswer({ answer: 0, item, version });
    const result = feedback.workedSteps[0]?.match(/(?<amount>[\d,]+) N/u)?.groups?.amount ?? "";
    const answer = parseLocalizedNumber({ locale: "pt", text: result });

    expect(checkMathAnswer({ answer: answer ?? 0, math, values }).isCorrect).toBe(true);

    expect(feedback).toMatchObject({
      correctAnswer: { number: version.answer },
      formattedAnswer: `${result}\u00A0N`,
      snapshot: { correctAnswer: `${result}\u00A0N` },
    });

    expect(toMathQuestionView({ item, version }).entry).toMatchObject({ locale: "pt" });
  });

  it.each([
    { entry: ANY_NUMBER, expected: "1.234", value: 1234 },
    { entry: ANY_NUMBER, expected: "14,29", value: 100 / 7 },
    { entry: ANY_NUMBER, expected: "333.333.333,33", value: 1e9 / 3 },
    { entry: { kind: "fraction", places: null } as const, expected: "0,667", value: 2 / 3 },
    { entry: ANY_NUMBER, expected: "0,00000000000000000000006", value: 6e-23 },
    { entry: ANY_NUMBER, expected: "0,125", value: 0.125 },
    { entry: ANY_NUMBER, expected: "1,23456", value: 1.23456 },
    { entry: { kind: "integer", places: null } as const, expected: "1", value: 1.0000000001 },
    { entry: { kind: "decimals", places: 2 } as const, expected: "1,23", value: 1.23456 },
  ])("shows $expected for $value under the entry rule", ({ entry, expected, value }) => {
    const calculation = {
      ...math,
      answer: value,
      solution: "q1",
      steps: [{ expression: "q1", text: "A intensidade é {result} N." }],
    };

    const content = { ...item.content, entry, math: calculation };
    const values = { q1: value };
    const version = withRecordedNumbers({ ...content, language: "pt", values });

    if (!version) {
      throw new Error("Missing draw");
    }

    const feedback = gradeMathAnswer({ answer: null, item: { ...item, content }, version });

    expect(feedback.workedSteps).toStrictEqual([`A intensidade é ${expected} N.`]);
    expect(feedback.formattedAnswer).toBe(`${expected}\u00A0N`);

    const answer = parseLocalizedNumber({ locale: "pt", text: expected });

    expect(
      checkMathAnswer({ answer: answer ?? 0, entry, math: calculation, values }).isCorrect,
    ).toBe(true);
  });

  it("keeps grouped amounts and the minus on the currency through a saved draw", () => {
    const money = {
      ...math,
      solution: "-cost",
      steps: [{ expression: "-cost", text: "Saldo: R$ {result}." }],
      unit: "R$",
    };

    expect(
      withRecordedNumbers({
        language: "pt",
        math: money,
        question: "Custo: R$ {cost}.",
        values: { cost: 1234.5 },
      }),
    ).toMatchObject({ question: "Custo: R$\u00A01.234,50.", steps: ["Saldo: −R$\u00A01.234,50."] });
  });

  it("shows a share in cents when the displayed amount passes the grader", () => {
    const share = {
      ...math,
      solution: "cost / people",
      steps: [{ expression: "cost / people", text: "Cada um paga R$ {result}." }],
      unit: "R$",
    };

    const values = { cost: 100, people: 3 };
    const version = withRecordedNumbers({ language: "pt", math: share, question, values });

    if (!version) {
      throw new Error("Missing share");
    }

    const feedback = gradeMathAnswer({
      answer: null,
      item: { ...item, content: { ...item.content, math: share } },
      version,
    });

    expect(feedback).toMatchObject({
      formattedAnswer: "R$\u00A033,33",
      workedSteps: ["Cada um paga R$\u00A033,33."],
    });

    expect(checkMathAnswer({ answer: 33.33, math: share, values }).isCorrect).toBe(true);
  });

  it("keeps both the correct choice and the distractor in their own explanations", () => {
    const check = toMathCheckContent({
      input: { context: null, correctReason: "A intensidade é {result} N.", math, question },
      language: "pt",
    });

    expect(check).toMatchObject({
      content: {
        options: [
          { reason: "A intensidade é 0,00006 N.", text: "0,00006\u00A0N" },
          { reason: "Dividir só por 3 dá 0,00018 N.", text: "0,00018\u00A0N" },
        ],
      },
    });
  });
});
