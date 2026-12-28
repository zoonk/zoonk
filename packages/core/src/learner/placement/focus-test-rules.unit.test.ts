import { assert, double, property } from "fast-check";
import { describe, expect, it } from "vitest";
import {
  type FocusCandidate,
  getFullTestQuestions,
  getQuickTestQuestions,
  hasUnknownStreak,
  rankFocus,
} from "./focus-test-rules";

describe("a sitting's promised count", () => {
  it("keeps the quick test at six questions, four when the exam has one subject", () => {
    expect(getQuickTestQuestions(24)).toBe(6);
    expect(getQuickTestQuestions(1)).toBe(4);
  });

  it("keeps the full test under half the exam's own paper, two questions a topic", () => {
    expect(getFullTestQuestions({ paperQuestions: 180, topics: 142 })).toBe(30);
    expect(getFullTestQuestions({ paperQuestions: 40, topics: 142 })).toBe(20);
    expect(getFullTestQuestions({ paperQuestions: null, topics: 5 })).toBe(10);
  });
});

describe('the hint after "I don\'t know yet" answers', () => {
  it("shows after three in a row and goes once the learner answers", () => {
    const unknown = Array.from({ length: 3 }, () => "dontKnow" as const);

    expect(hasUnknownStreak(unknown.slice(1))).toBe(false);
    expect(hasUnknownStreak(["correct", ...unknown])).toBe(true);
    expect(hasUnknownStreak([...unknown, "wrong"])).toBe(false);
  });
});

function candidate(overrides: Partial<FocusCandidate> & { key: string }): FocusCandidate {
  return { belief: 0.5, share: 0.1, ...overrides };
}

function subjects(count: number): FocusCandidate[] {
  return Array.from({ length: count }, (_, index) => candidate({ key: `subject-${index}` }));
}

describe("the suggested focus", () => {
  it("keeps a system incumbent until a challenger needs over ten percent more", () => {
    const incumbent = candidate({ key: "current", share: 0.2 });
    const challenger = (share: number) => candidate({ key: "new", share });

    expect(rankFocus([challenger(0.218), incumbent], { incumbent: ["current"] })[0]?.key).toBe(
      "current",
    );

    expect(rankFocus([challenger(0.22), incumbent], { incumbent: ["current"] })[0]?.key).toBe(
      "current",
    );

    expect(rankFocus([challenger(0.23), incumbent], { incumbent: ["current"] })[0]?.key).toBe(
      "new",
    );

    expect(rankFocus([challenger(0.218), incumbent])[0]?.key).toBe("new");
  });

  it("never replaces a positive-need incumbent for a gain smaller than the margin", async () => {
    await assert(
      property(
        double({ max: 0.4, min: 0.01, noNaN: true }),
        double({ max: 0.099, min: 0, noNaN: true }),
        (share, gain) => {
          const ranked = rankFocus(
            [
              candidate({ key: "new", share: share * (1 + gain) }),
              candidate({ key: "current", share }),
            ],
            { incumbent: ["current"] },
          );

          expect(ranked[0]?.key).toBe("current");
        },
      ),
    );
  });

  it("ranks by the exam's share times what the answers leave unknown", () => {
    const ranked = rankFocus([
      candidate({ belief: 0.9, key: "right" }),
      candidate({ key: "notAsked" }),
      candidate({ belief: 0.1, key: "missed" }),
      candidate({ key: "written" }),
      candidate({ key: "light", share: 0.01 }),
      candidate({ key: "heavy", share: 0.3 }),
    ]);

    expect(ranked).toStrictEqual([{ key: "heavy" }, { key: "missed" }]);
  });

  it("keeps a subject answered right eligible when it still weighs most", () => {
    const ranked = rankFocus([
      candidate({ belief: 0.8, key: "heavy", share: 0.6 }),
      candidate({ key: "light", share: 0.05 }),
    ]);

    expect(ranked).toStrictEqual([{ key: "heavy" }]);
  });

  it("suggests one subject in three, three at most, and none for a single subject", () => {
    expect(rankFocus(subjects(1))).toHaveLength(0);
    expect(rankFocus(subjects(2))).toHaveLength(1);
    expect(rankFocus(subjects(5))).toHaveLength(1);
    expect(rankFocus(subjects(6))).toHaveLength(2);
    expect(rankFocus(subjects(24))).toHaveLength(3);
  });

  it("leaves out a subject the learner fully knows", () => {
    expect(
      rankFocus([candidate({ belief: 1, key: "known" }), candidate({ key: "other" })]),
    ).toStrictEqual([{ key: "other" }]);
  });
});
