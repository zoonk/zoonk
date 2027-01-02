import { describe, expect, it } from "vitest";
import { isolateRightToLeftPieces } from "./right-to-left";
import cases from "./right-to-left-native-fixtures.json" with { type: "json" };

describe(isolateRightToLeftPieces, () => {
  /** The iPhone and Android apps' own versions read the same cases, where ⟦ ⟧ stand for the unseen characters. */
  it.each(cases)("keeps the marks of $name on their own side", ({ drawn, pieces }) => {
    expect(
      isolateRightToLeftPieces(pieces).map((text) =>
        text.replaceAll("\u2067", "⟦").replaceAll("\u2069", "⟧"),
      ),
    ).toStrictEqual(drawn);
  });
});
