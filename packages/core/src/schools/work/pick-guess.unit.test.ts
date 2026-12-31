import { describe, expect, it } from "vitest";
import { pickGuesses } from "./pick-guess";

const NOTHING: Parameters<typeof pickGuesses>[0] = {
  askable: new Set(["percent", "decimals", "ratios"]),
  given: { lessonIds: [], skillIds: [] },
  groups: [],
  nextLessonId: null,
  taught: [],
};

const PERCENT = { lessonIds: ["percent lesson"], skillIds: ["percent"] };
const STUCK = { personIds: ["isaac", "kira"], skillId: "decimals" };

describe(pickGuesses, () => {
  it("offers practice on what was just taught before anything else", () => {
    const guesses = pickGuesses({
      ...NOTHING,
      groups: [STUCK],
      nextLessonId: "next",
      taught: [PERCENT],
    });

    expect(guesses).toStrictEqual([
      { because: "taught", kind: "practice", personIds: [], skillId: "percent" },
    ]);
  });

  it("offers its lesson when there's no question about it for them", () => {
    const guesses = pickGuesses({ ...NOTHING, askable: new Set(), taught: [PERCENT] });

    expect(guesses).toStrictEqual([
      { because: "taught", kind: "lesson", lessonId: "percent lesson", personIds: [] },
    ]);
  });

  it("offers practice on a lesson they did before it was taught", () => {
    const given = { lessonIds: ["percent lesson"], skillIds: [] };

    expect(pickGuesses({ ...NOTHING, given, taught: [PERCENT] })).toMatchObject([
      { kind: "practice", skillId: "percent" },
    ]);
  });

  it("goes on to who's stuck once what was taught had its turn, and never gives it twice", () => {
    const given = { lessonIds: [], skillIds: ["percent"] };

    const second = { personIds: ["omar", "ava"], skillId: "ratios" };
    const groups = [STUCK, second, { personIds: ["leo", "theo"], skillId: "nothing to ask" }];

    expect(
      pickGuesses({ ...NOTHING, given, groups, nextLessonId: "next", taught: [PERCENT] }),
    ).toStrictEqual([
      { because: "stuck", kind: "practice", ...STUCK },
      { because: "stuck", kind: "practice", ...second },
    ]);
  });

  it("goes on to the next lesson, and says nothing when there's none", () => {
    expect(pickGuesses({ ...NOTHING, nextLessonId: "next" })).toStrictEqual([
      { because: "next", kind: "lesson", lessonId: "next", personIds: [] },
    ]);

    expect(pickGuesses(NOTHING)).toStrictEqual([]);
  });
});
