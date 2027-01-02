import { describe, expect, it } from "vitest";
import { nameOwnWork } from "./name-own-work";

const name = (prompt: string) => nameOwnWork({ locale: "en", prompt });

describe(nameOwnWork, () => {
  it("is the first sentence, with nothing hanging at its end", () => {
    expect(name("What did your two plants show? Write it for a friend.")).toBe(
      "What did your two plants show?",
    );

    expect(name(" Draw your street.\nLabel three things.")).toBe("Draw your street");
  });

  it("stops at a whole word when that's too long for a title", () => {
    expect(name("Photograph the shadow of the same stick at eight, at noon and at four")).toBe(
      "Photograph the shadow of the same stick…",
    );

    expect(name("")).toBe("");
  });
});
