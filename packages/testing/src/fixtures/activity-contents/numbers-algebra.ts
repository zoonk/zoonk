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
};
