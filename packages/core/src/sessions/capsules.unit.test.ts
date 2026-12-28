import { describe, expect, it } from "vitest";
import {
  type CapsuleItemCandidate,
  fillCapsules,
  getCapsuleFormat,
  groupIntoCapsules,
  orderCapsuleItems,
} from "./capsules";

function item(
  id: string,
  skillId: string,
  format: CapsuleItemCandidate["format"] = "multipleChoice",
  lastAnsweredAt: string | null = null,
): CapsuleItemCandidate {
  return {
    content:
      format === "matchPairs"
        ? {
            pairs: [
              { left: "a", right: "b" },
              { left: "c", right: "d" },
            ],
          }
        : { options: [{ text: "Yes" }, { text: "No" }], question: "Is it due?" },
    format,
    id,
    lastAnsweredAt: lastAnsweredAt ? new Date(lastAnsweredAt) : null,
    skillId,
  };
}

describe(groupIntoCapsules, () => {
  it("groups due skills by the lesson that taught them, most urgent capsule first", () => {
    expect(
      groupIntoCapsules([
        { lessonId: "discounts", skillId: "a", title: "Discounts" },
        { lessonId: null, skillId: "b", title: "Ratios" },
        { lessonId: "discounts", skillId: "c", title: "Discounts" },
      ]),
    ).toStrictEqual([
      { key: "discounts", lessonId: "discounts", skillIds: ["a", "c"], title: "Discounts" },
      { key: "skill:b", lessonId: null, skillIds: ["b"], title: "Ratios" },
    ]);
  });
});

describe(orderCapsuleItems, () => {
  it("asks questions read at a glance before long ones, whatever was answered last", () => {
    const long = {
      ...item("long", "a"),
      content: { context: "A".repeat(400), options: [{ text: "Yes" }], question: "Why?" },
    };

    const candidates = [long, item("short", "a", "multipleChoice", "2026-09-01T10:00:00Z")];

    expect(orderCapsuleItems({ candidates, netScoring: false, skillIds: ["a"] })).toStrictEqual([
      "short",
      "long",
    ]);

    expect(
      orderCapsuleItems({ candidates: [long], netScoring: false, skillIds: ["a"] }),
    ).toStrictEqual(["long"]);
  });

  it("puts the goal's own questions first among those as quick to read, and long ones last", () => {
    const ownLong = {
      ...item("own-long", "a"),
      content: { context: "A".repeat(320), options: [{ text: "Yes" }], question: "Why?" },
      forGoal: true,
    };

    const own = { ...item("own", "a"), forGoal: true };
    const candidates = [item("short1", "a"), item("short2", "a"), ownLong, own];

    expect(orderCapsuleItems({ candidates, netScoring: false, skillIds: ["a"] })).toStrictEqual([
      "own",
      "short1",
      "short2",
      "own-long",
    ]);
  });

  it("fills a round with short questions from any skill before a long one", () => {
    const long = {
      ...item("long", "b"),
      content: { context: "A".repeat(600), options: [{ text: "Yes" }], question: "Why?" },
    };

    const candidates = [item("short1", "a"), item("short2", "a"), item("short3", "a"), long];

    expect(
      orderCapsuleItems({ candidates, netScoring: false, skillIds: ["a", "b"] }),
    ).toStrictEqual(["short1", "short2", "short3", "long"]);
  });

  it("takes one question per skill in turn, least recently answered first", () => {
    const candidates = [
      item("a-old", "a", "multipleChoice", "2026-09-01T10:00:00Z"),
      item("a-new", "a"),
      item("b-1", "b", "trueFalse"),
      item("a-essay", "a", "essay"),
      item("c-1", "c"),
      item("b-2", "b"),
    ];

    expect(
      orderCapsuleItems({ candidates, netScoring: false, skillIds: ["a", "b"] }),
    ).toStrictEqual(["a-new", "b-1", "a-old", "b-2"]);
  });

  it("opens with a match board only when it comes first, and asks one at most", () => {
    const pairs = item("pairs", "b", "matchPairs", "2026-09-01T10:00:00Z");
    const choice = item("choice", "a");

    expect(
      orderCapsuleItems({ candidates: [pairs, choice], netScoring: false, skillIds: ["a", "b"] }),
    ).toStrictEqual(["choice"]);

    expect(
      orderCapsuleItems({
        candidates: [{ ...pairs, forGoal: true }, choice],
        netScoring: false,
        skillIds: ["a", "b"],
      }),
    ).toStrictEqual(["pairs", "choice"]);

    expect(
      orderCapsuleItems({ candidates: [pairs], netScoring: false, skillIds: ["b"] }),
    ).toStrictEqual(["pairs"]);
  });

  it("puts the statements of a net-scored exam first and fills with its other questions", () => {
    const candidates = [
      item("pairs", "a", "matchPairs"),
      item("choice", "a"),
      item("tf", "a", "trueFalse", "2026-09-01T10:00:00Z"),
    ];

    expect(orderCapsuleItems({ candidates, netScoring: true, skillIds: ["a"] })).toStrictEqual([
      "tf",
      "choice",
    ]);

    expect(orderCapsuleItems({ candidates: [], netScoring: false, skillIds: ["a"] })).toStrictEqual(
      [],
    );
  });
});

const format = (asked: CapsuleItemCandidate[], netScoring = true) =>
  getCapsuleFormat({ asked, netScoring });

describe(getCapsuleFormat, () => {
  it("scores net only a capsule of statements alone", () => {
    const [statement, choice] = [item("tf", "a", "trueFalse"), item("choice", "a")];

    expect(format([statement])).toBe("swipe");
    expect(format([statement], false)).toBe("rapidFire");
    expect(format([statement, choice])).toBe("rapidFire");
    expect(format([item("pairs", "a", "matchPairs")])).toBe("matchPairs");
  });
});

const capsule = (key: string, count: number, recordings: readonly number[] = []) => ({
  itemIds: Array.from({ length: count }, (_, index) => `${key}${index + 1}`),
  key,
  latelyIds: [] as string[],
  recordings: recordings.map((size, set) =>
    Array.from({ length: size }, (_, index) => `${key}-heard${set + 1}.${index + 1}`),
  ),
});

const count = (filled: ReturnType<typeof fillCapsules>) => filled.map(({ asked }) => asked.length);

describe(fillCapsules, () => {
  it("fills the room from few topics by asking more on each, and asks many topics a few each", () => {
    expect(count(fillCapsules({ cap: 10, capsules: [capsule("a", 12)] }))).toStrictEqual([10]);

    expect(
      count(fillCapsules({ cap: 10, capsules: [capsule("a", 6), capsule("b", 6)] })),
    ).toStrictEqual([5, 5]);

    expect(
      count(
        fillCapsules({ cap: 10, capsules: ["a", "b", "c", "d"].map((key) => capsule(key, 6)) }),
      ),
    ).toStrictEqual([4, 3, 3]);

    expect(count(fillCapsules({ cap: 10, capsules: [capsule("a", 4)] }))).toStrictEqual([4]);
  });

  it("asks one answered this week only once every topic's others run out", () => {
    const recent = { ...capsule("a", 0), latelyIds: ["a1", "a2"] };

    expect(count(fillCapsules({ cap: 10, capsules: [recent, capsule("b", 10)] }))).toStrictEqual([
      10,
    ]);

    expect(count(fillCapsules({ cap: 10, capsules: [recent, capsule("b", 8)] }))).toStrictEqual([
      2, 8,
    ]);
  });

  it("asks a recording whole or not at all", () => {
    const filled = fillCapsules({
      cap: 10,
      capsules: [capsule("a", 0, [6]), capsule("b", 0, [6]), capsule("c", 8)],
    });

    expect(filled.map(({ asked, capsule: { key } }) => [key, asked.length])).toStrictEqual([
      ["a", 6],
      ["c", 4],
    ]);
  });

  it("asks more recordings whole only when the other questions can't fill it", () => {
    const heard = capsule("a", 0, [2, 2, 2, 2, 2]);

    expect(count(fillCapsules({ cap: 10, capsules: [heard] }))).toStrictEqual([10]);

    expect(count(fillCapsules({ cap: 10, capsules: [heard, capsule("b", 9)] }))).toStrictEqual([
      2, 8,
    ]);

    expect(count(fillCapsules({ cap: 10, capsules: [heard, capsule("b", 4)] }))).toStrictEqual([
      6, 4,
    ]);
  });
});
