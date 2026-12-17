import { describe, expect, it } from "vitest";
import { isQuotedInRow } from "./written-claim-names";

const SHEET = [
  "Task 21 | Full solution includes a ray diagram for the lens | 3",
  "Task 24 | Full solution includes a labeled diagram of each force on both bodies and the net acceleration | 3",
].join("\n");

const FORCES =
  "Full solution includes a labeled diagram of each force on both bodies and the net acceleration";

describe(isQuotedInRow, () => {
  it("finds a level whose passage skips from its opening words to the row's points", () => {
    expect(
      isQuotedInRow({
        passage: "Task 24 … Full solution includes … 3",
        quote: FORCES,
        text: SHEET,
      }),
    ).toBe(true);
  });

  it("refuses a level whose passage's heading belongs to the row above", () => {
    expect(
      isQuotedInRow({
        passage: "Task 21 … Full solution includes … 3",
        quote: FORCES,
        text: SHEET,
      }),
    ).toBe(false);
  });
});
