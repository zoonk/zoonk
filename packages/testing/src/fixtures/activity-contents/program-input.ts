import { explained } from "./activity-checks";

/** Code activities whose programs read what someone types, as a lesson on input() has them. */
export const programInputFixtures = {
  codeRunner: {
    check: explained("f-strings put each value where its name sits, so quantity comes first."),
    fields: {
      editableLines: [3],
      expectedOutput: "Product: tea\nQuantity: 3\n3 x tea",
      input: ["tea", "3"],
      language: "python",
      mistakes: [
        { feedback: "The quantity comes first.", output: "Product: tea\nQuantity: 3\ntea x 3" },
      ],
      solution:
        'product = input("Product: ")\nquantity = int(input("Quantity: "))\nprint(f"{quantity} x {product}")',
      starterCode:
        'product = input("Product: ")\nquantity = int(input("Quantity: "))\nprint(f"{product} x {quantity}")',
    },
    prompt: "Fix the last line so the order reads as the quantity, then the product.",
    template: "codeRunner",
  },
  codeTracer: {
    check: explained("input() reads 3 as text, and int() turns it into a number, so total is 6."),
    fields: {
      code: 'product = input("Product: ")\nquantity = int(input("Quantity: "))\ntotal = quantity * 2',
      input: ["tea", "3"],
      language: "python",
      pauses: [
        {
          options: [
            { id: "a", text: "6" },
            { id: "b", text: "33" },
          ],
          question: "What's the total?",
          step: 2,
          variable: "total",
        },
      ],
      trace: [
        { line: 1, values: [{ name: "product", value: "tea" }] },
        { line: 2, values: [{ name: "quantity", value: 3 }] },
        { line: 3, values: [{ name: "total", value: 6 }] },
      ],
      watch: ["product", "quantity", "total"],
    },
    prompt: "Step through the order and predict the total.",
    template: "codeTracer",
  },
};
