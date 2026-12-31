import { describe, expect, it } from "vitest";
import { cutTopicText, getTopicTitle } from "./topic-title";

const OFFICIAL =
  "Fluently divide multi-digit numbers using the standard algorithm, and explain each step of the work.";

describe("what a topic is called", () => {
  it("is its short name, then its own words cut short, and its code when those can't be shown", () => {
    const topic = { code: "6.NS.B.2", hidesText: false, shortTitle: null, text: OFFICIAL };

    expect(getTopicTitle({ ...topic, shortTitle: "Long division" })).toBe("Long division");
    expect(getTopicTitle(topic)).toBe("Fluently divide multi-digit numbers using the standard…");
    expect(getTopicTitle({ ...topic, hidesText: true })).toBe("6.NS.B.2");
  });

  it.each([
    ["Tide tables.", "Tide tables"],
    ["Read a tide table (high and low water) and say when a boat can leave", "Read a tide table"],
    [
      "**Estimate** sums to the nearest 0.5, using number lines, and check them with a friend",
      "Estimate sums to the nearest 0.5, using number lines",
    ],
    [
      "Oceanos, mares e rios: como a água circula pelo planeta e chega às casas da cidade",
      "Oceanos, mares e rios",
    ],
  ])("cuts %j where it still makes sense", (text, title) => {
    expect(cutTopicText(text)).toBe(title);
  });
});
