import { describe, expect, it } from "vitest";
import { describeFigureAtStart } from "./figure-at-start";

describe(describeFigureAtStart, () => {
  it("checks the names a learner sees for a selected position and its result", () => {
    const drawing = describeFigureAtStart(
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

    expect(drawing).toContain("Rooms: starts at Two bedrooms");
    expect(drawing).toContain("Phrase: There are");
  });
});
