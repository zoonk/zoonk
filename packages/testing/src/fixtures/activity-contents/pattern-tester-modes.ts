import { explained } from "./activity-checks";

/** A formula pattern tester for algebra, written as the lesson writes it, and one for a spreadsheet. */
export const patternTesterModes = {
  algebra: {
    check: explained("Each kit costs p plus 2 for shipping, and five kits cost 5(p + 2)."),
    fields: {
      examples: [
        { inputs: [{ name: "p", value: 3 }], output: 25 },
        { inputs: [{ name: "p", value: 8 }], output: 50 },
        { inputs: [{ name: "p", value: 10 }], output: 60 },
      ],
      hints: [{ hint: "Add the shipping to each kit first.", mistake: "Shipping added once" }],
      mode: "formula",
      solution: "5(p + 2)",
      task: "A kit costs p dollars plus $2 shipping. Write the cost of five kits.",
      tolerance: { kind: "absolute", value: 0 },
    },
    prompt: "Write the formula.",
    template: "patternTester",
  },
  spreadsheet: {
    check: explained("The new price is the price plus the price times the rate: A1*(1+B1)."),
    fields: {
      examples: [
        {
          inputs: [
            { name: "A1", value: 100 },
            { name: "B1", value: 0.2 },
          ],
          output: 120,
        },
        {
          inputs: [
            { name: "A1", value: 50 },
            { name: "B1", value: 0.1 },
          ],
          output: 55,
        },
      ],
      hints: [{ hint: "Add the increase to the price.", mistake: "Only the increase" }],
      mode: "formula",
      solution: "A1*(1+B1)",
      task: "Price A1 goes up by rate B1. What's the new price?",
      tolerance: { kind: "absolute", value: 0.01 },
    },
    prompt: "Write the formula.",
    template: "patternTester",
  },
};
