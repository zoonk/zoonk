import { describe, expect, it } from "vitest";
import { getTextDirection, isolateRightToLeftPieces } from "./right-to-left";
import cases from "./right-to-left-native-fixtures.json" with { type: "json" };

describe(getTextDirection, () => {
  it.each(["he", "ar", "arz", "fa", "ur", "ps", "pbt", "pa-PK"])(
    "runs %s right to left",
    (language) => {
      expect(getTextDirection(language)).toBe("rtl");
    },
  );

  it.each(["en", "sr", "ja", "pa-IN"])("runs %s left to right", (language) => {
    expect(getTextDirection(language)).toBe("ltr");
  });
});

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
