import { describe, expect, it } from "vitest";
import { chartMismatch, describeFigureForCheck } from "./figure-at-start";

describe(describeFigureForCheck, () => {
  it("checks the names a learner sees for a selected position and its result", () => {
    const { figureAtStart } = describeFigureForCheck(
      {
        fields: {
          outputs: [
            {
              formula: "rooms",
              id: "phrase",
              label: "Phrase",
              states: [
                { label: "There is", value: 1 },
                { label: "There are", value: 2 },
              ],
            },
          ],
          shapes: {
            alt: "One or two bedrooms",
            items: [{ height: "10", kind: "rectangle", width: "10*rooms", x: "10", y: "10" }],
          },
          variables: [
            {
              choices: [
                { label: "One bedroom", value: 1 },
                { label: "Two bedrooms", value: 2 },
              ],
              initial: 2,
              label: "Rooms",
              max: 2,
              min: 1,
              name: "rooms",
              step: 1,
            },
          ],
        },
        template: "formulaModel",
      },
      "en",
    );

    expect(figureAtStart).toContain("Rooms: starts at Two bedrooms");
    expect(figureAtStart).toContain("Phrase: There are");
  });
});

describe(chartMismatch, () => {
  it("checks the named reading on reachable steps, even for values smaller than a billionth", () => {
    const content = {
      fields: {
        outputs: [
          { formula: "n", id: "count", label: "Count" },
          { formula: "n/10000000000", id: "length", label: "Length" },
        ],
        variables: [{ initial: 1, label: "Atoms", max: 5, min: 1, name: "n", step: 2 }],
      },
      template: "formulaModel" as const,
    };

    const pair = { expected: 3e-10, input: 3, reading: "Length" };

    expect(chartMismatch({ content, pairs: [pair] })).toBeNull();
    expect(chartMismatch({ content, pairs: [{ ...pair, expected: 0 }] })).not.toBeNull();

    expect(
      chartMismatch({ content, pairs: [{ ...pair, expected: 2e-10, input: 2 }] }),
    ).not.toBeNull();
  });
});
