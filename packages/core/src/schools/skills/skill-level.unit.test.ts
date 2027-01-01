import { describe, expect, it } from "vitest";
import { findSkillLevel } from "./skill-level";

/** The newest first: R is right and W is wrong. */
const levelsOf = (...students: string[]) =>
  students.map((answers) => findSkillLevel(Array.from(answers, (answer) => answer === "R")));

describe(findSkillLevel, () => {
  it("lets one slip among the last four change nothing", () => {
    expect(levelsOf("RRRR", "WRRR", "RRWR")).toStrictEqual(["knows", "knows", "knows"]);
    expect(levelsOf("WWWW", "RWWW", "WWRW")).toStrictEqual(["needsHand", "needsHand", "needsHand"]);
    expect(levelsOf("RWRW")).toStrictEqual(["gettingThere"]);
  });

  it("asks that every answer agree while there are only two or three", () => {
    expect(levelsOf("RR", "RRR")).toStrictEqual(["knows", "knows"]);
    expect(levelsOf("WW", "WWW")).toStrictEqual(["needsHand", "needsHand"]);

    expect(levelsOf("RW", "RRW", "WWR")).toStrictEqual([
      "gettingThere",
      "gettingThere",
      "gettingThere",
    ]);
  });

  it("says nothing of somebody who answered once, and forgets what came before the last four", () => {
    expect(levelsOf("", "R", "W")).toStrictEqual([null, null, null]);
    expect(levelsOf("RRRRWWWWWWWW")).toStrictEqual(["knows"]);
  });
});
