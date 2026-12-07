/* oxlint-disable no-magic-numbers -- Fixture content is literal lesson data. */
import { explained, numericCheck } from "./activity-checks";

/** Combination grids: one read to count from, one filled with numbers, and a Punnett square filled square by square. */
export const combinationGridModes = {
  dice: {
    check: {
      ...numericCheck(0.1667, {
        explanation: "6 of the 36 squares add up to 7, and 6 ÷ 36 is about 0.167.",
        question: "What is the chance of a 7, as a decimal?",
      }),
      output: "7",
    },
    fields: {
      columns: { label: "Second die", values: [1, 2, 3, 4, 5, 6] },
      rows: { label: "First die", values: [1, 2, 3, 4, 5, 6] },
      rule: "sum",
      title: "Two dice",
    },
    prompt: "Every way two dice can land. How often do they add up to 7?",
    template: "combinationGrid",
  },
  fillTheSquare: {
    check: explained("Each square takes one allele from each parent."),
    fields: {
      columns: { label: "White parent", values: ["p", "p"] },
      rows: { label: "Purple parent", values: ["P", "p"] },
      rule: "alleles",
      title: "Flower color",
      traits: { dominant: "Purple", recessive: "White" },
    },
    prompt: "Cross a purple Pp pea with a white pp pea.",
    template: "combinationGrid",
  },
  timesTable: {
    check: explained("Each square is its row's number times its column's."),
    fields: {
      columns: { label: "Times", values: [1, 2, 3] },
      rows: { label: "Number", values: [2, 3, 4] },
      rule: "product",
      title: "Times table",
    },
    prompt: "Fill in the times table.",
    template: "combinationGrid",
  },
};
