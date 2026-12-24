import { describe, expect, it } from "vitest";
import { leaveOut, takeNamesOut } from "./names-around";

const NAMES = {
  near: ["Ava", "Moss", "Will Green", "Will", "Carl Yoon"],
  staff: ["Green", "Yoon"],
  staffFirst: ["Will", "Carl"],
};

describe(takeNamesOut, () => {
  it("leaves the numbers of an answer, and puts the names of a model's answer back", () => {
    const { putBack, texts } = takeNamesOut({
      names: { near: ["Ava"], staff: ["Yoon"], staffFirst: [] },
      of: "answer",
      texts: ["Ava says 1939-1945", "503-555-0143", "Ask Carl Yoon at (503) 555-0143"],
    });

    expect(texts).toStrictEqual(["⟦1⟧ says 1939-1945", "503-555-0143", "Ask Carl ⟦2⟧ at ⟦0⟧"]);

    expect(putBack({ reason: "⟦1⟧ gives the years" })).toStrictEqual({
      reason: "Ava gives the years",
    });

    expect(putBack({ reason: "⟦7⟧ gives the years" })).toBeNull();
  });
});

describe(leaveOut, () => {
  it("keeps the names and colors a question is about, whoever is called that", () => {
    expect(leaveOut(NAMES, "Ava has 3 apples. What color is a leaf? green")).toStrictEqual({
      near: ["Moss", "Will Green", "Will", "Carl Yoon"],
      staff: ["Yoon"],
      staffFirst: ["Will", "Carl"],
    });
  });
});
