import { describe, expect, it } from "vitest";
import { insertAtCursor } from "./insert-at-cursor";

describe(insertAtCursor, () => {
  it("inserts at the cursor and moves the cursor after the text", () => {
    expect(
      insertAtCursor({
        selectionEnd: 3,
        selectionStart: 3,
        snippet: { before: String.raw`\d` },
        value: "^ab$",
      }),
    ).toStrictEqual({ cursor: 5, value: String.raw`^ab\d$` });
  });

  it("wraps a selection", () => {
    expect(
      insertAtCursor({
        selectionEnd: 7,
        selectionStart: 1,
        snippet: { after: ")", before: "(" },
        value: String.raw`^-\d{4}$`,
      }),
    ).toStrictEqual({ cursor: 8, value: String.raw`^(-\d{4})$` });
  });
});
