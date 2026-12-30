import { describe, expect, it } from "vitest";
import { listPostingPieces, readPieces, toNumberedPage } from "./posting-lines";

const PAGE = `Baker
What you'll do
• Bake 200 loaves a night • Shape them by hand
1. Open the shop at 5.
You bake rye and wheat bread. You'll never work on Sundays. We pay €16.50 an hour, and more at night.`;

describe(readPieces, () => {
  it("shows only the page's own words, whatever numbers it's given", () => {
    const pieces = listPostingPieces(PAGE);

    expect(toNumberedPage(pieces)).toBe(
      [
        "1. Baker",
        "2. What you'll do",
        "3. Bake 200 loaves a night",
        "4. Shape them by hand",
        "5. Open the shop at 5.",
        "6. You bake rye and wheat bread.",
        "7. You'll never work on Sundays.",
        "8. We pay €16.50 an hour, and more at night.",
      ].join("\n"),
    );

    expect(readPieces({ numbers: [4, 3, 3, 0, 99], pieces })).toStrictEqual([
      "Bake 200 loaves a night",
      "Shape them by hand",
    ]);
  });

  it("keeps a paragraph's sentences together only where the paragraph has them so", () => {
    const pieces = listPostingPieces(PAGE);

    expect(readPieces({ numbers: [6, 7], pieces })).toStrictEqual([
      "You bake rye and wheat bread. You'll never work on Sundays.",
    ]);

    expect(readPieces({ numbers: [6, 8], pieces })).toStrictEqual([
      "You bake rye and wheat bread.",
      "We pay €16.50 an hour, and more at night.",
    ]);
  });
});
