import { describe, expect, it } from "vitest";
import { blankStem } from "./pattern-cells";

describe("pattern cells", () => {
  it("leaves the ending off a blank's answer", () => {
    expect(blankStem(["áis", "éis", "en"], "coméis")).toBe("com");
    expect(blankStem(["os", "emos"], "comemos")).toBe("com");
  });
});
