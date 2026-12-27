/* oxlint-disable no-magic-numbers -- Fixture content is literal lesson data. */
import { numericCheck } from "./activity-checks";

export const numbersAlgebraActivities = {
  formulaModel: {
    check: numericCheck(3869.68, {
      explanation: "At 7% a year, $1,000 grows to $3,869.68 in 20 years.",
      inputs: [{ name: "rate", value: 7 }],
      question: "What is $1,000 worth after 20 years at 7% a year?",
      unit: "$",
    }),
    fields: {
      compareAt: 5,
      outputs: [
        {
          formula: "1000 * (1 + rate / 100) ^ 20",
          id: "value",
          label: "Value after 20 years",
          unit: "$",
        },
      ],
      variables: [
        { initial: 5, label: "Rate per year", max: 12, min: 0, name: "rate", step: 0.5, unit: "%" },
      ],
    },
    prompt: "Move the rate and watch $1,000 grow over 20 years.",
    template: "formulaModel",
  },
  sheet: {
    check: {
      explanation: "Each real you put toward leisure leaves one less for savings.",
      kind: "explore",
    },
    fields: {
      derived: [{ label: "Savings after six months", periods: 6, row: "savings" }],
      rows: [
        { id: "essentials", initial: 1800, label: "Essentials" },
        { id: "course", initial: 300, label: "Course" },
        { edit: { max: 600, min: 0, step: 50 }, id: "leisure", initial: 0, label: "Leisure" },
        { edit: { max: 600, min: 0, step: 50 }, id: "savings", initial: 0, label: "Savings" },
      ],
      total: 2400,
      unit: "BRL",
    },
    practice: {
      bridge: {
        text: "You expect R$2,400 this month. Essentials and a course are covered. Try a split to see what you could save.",
        title: "Plan June’s budget",
      },
      hints: [
        { text: "Use plus and minus to adjust either amount." },
        { text: "Check how much you still have left to allocate." },
      ],
    },
    prompt: "Split the remaining R$300 between leisure and savings.",
    template: "sheet",
  },
};
