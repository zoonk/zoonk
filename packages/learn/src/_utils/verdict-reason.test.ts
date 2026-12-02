import { describe, expect, it } from "vitest";
import { getVerdictReason } from "./verdict-reason";

describe(getVerdictReason, () => {
  it("keeps a short reason whole, with nothing more to explain", () => {
    expect(
      getVerdictReason({ feedback: "After **dois** the noun is plural.", language: "en" }),
    ).toStrictEqual({ more: false, reason: "After **dois** the noun is plural." });
  });

  it("takes the first sentence of a long reason and leaves the rest to Explain", () => {
    const feedback = `A photon's energy grows as its wavelength shrinks. ${"Violet has the shortest waves of these four colors. ".repeat(4)}`;

    expect(getVerdictReason({ feedback, language: "en" })).toStrictEqual({
      more: true,
      reason: "A photon's energy grows as its wavelength shrinks.",
    });
  });

  it("never cuts a sentence inside math", () => {
    const feedback = `Since $E = h \\cdot f. ${"x".repeat(200)}$ holds, the energy grows.`;

    expect(getVerdictReason({ feedback, language: "en" })).toStrictEqual({
      more: true,
      reason: null,
    });
  });

  it("leaves a list or code to Explain", () => {
    expect(getVerdictReason({ feedback: "- one\n- two", language: "en" })).toStrictEqual({
      more: true,
      reason: null,
    });
  });

  it("has no reason without feedback", () => {
    expect(getVerdictReason({ feedback: null, language: "en" })).toStrictEqual({
      more: false,
      reason: null,
    });
  });
});
