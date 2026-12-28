import { describe, expect, it } from "vitest";
import {
  type CapsuleItemCandidate,
  fillCapsules,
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

    expect(orderCapsuleItems({ candidates, netScoring: false, skillIds: ["a"] })).toStrictEqual({
      format: "rapidFire",
      itemIds: ["short", "long"],
    });

    expect(
      orderCapsuleItems({ candidates: [long], netScoring: false, skillIds: ["a"] }),
    ).toStrictEqual({ format: "rapidFire", itemIds: ["long"] });
  });

  it("keeps the learner's field questions first, long ones included", () => {
    const fieldLong = {
      ...item("field-long", "a"),
      content: { context: "A".repeat(320), options: [{ text: "Yes" }], question: "Why?" },
      inField: true,
    };

    const candidates = [item("short1", "a"), item("short2", "a"), item("short3", "a"), fieldLong];

    expect(
      orderCapsuleItems({ candidates, netScoring: false, skillIds: ["a"] }).itemIds,
    ).toStrictEqual(["field-long", "short1", "short2", "short3"]);
  });

  it("fills a round with short questions from any skill before a long one", () => {
    const long = {
      ...item("long", "b"),
      content: { context: "A".repeat(600), options: [{ text: "Yes" }], question: "Why?" },
    };

    const candidates = [item("short1", "a"), item("short2", "a"), item("short3", "a"), long];

    expect(
      orderCapsuleItems({ candidates, netScoring: false, skillIds: ["a", "b"] }).itemIds,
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
    ).toStrictEqual({ format: "rapidFire", itemIds: ["a-new", "b-1", "a-old", "b-2"] });
  });

  it("opens with a match board only when it comes first, and asks one at most", () => {
    const pairs = item("pairs", "b", "matchPairs", "2026-09-01T10:00:00Z");
    const choice = item("choice", "a");

    expect(
      orderCapsuleItems({ candidates: [pairs, choice], netScoring: false, skillIds: ["a", "b"] }),
    ).toStrictEqual({ format: "rapidFire", itemIds: ["choice"] });

    expect(
      orderCapsuleItems({
        candidates: [{ ...pairs, inField: true }, choice],
        netScoring: false,
        skillIds: ["a", "b"],
      }),
    ).toStrictEqual({ format: "rapidFire", itemIds: ["pairs", "choice"] });

    expect(
      orderCapsuleItems({ candidates: [pairs], netScoring: false, skillIds: ["b"] }),
    ).toStrictEqual({ format: "matchPairs", itemIds: ["pairs"] });
  });

  it("selects statements for net-scored exams and defaults to rapid-fire for recordings", () => {
    const candidates = [
      item("pairs", "a", "matchPairs"),
      item("tf", "a", "trueFalse", "2026-09-01T10:00:00Z"),
    ];

    expect(orderCapsuleItems({ candidates, netScoring: true, skillIds: ["a"] })).toStrictEqual({
      format: "swipe",
      itemIds: ["tf"],
    });

    expect(orderCapsuleItems({ candidates: [], netScoring: false, skillIds: ["a"] })).toStrictEqual(
      { format: "rapidFire", itemIds: [] },
    );
  });
});

const capsule = (key: string, count: number, recordings = 0) => ({
  itemIds: Array.from({ length: count }, (_, index) => `${key}${index + 1}`),
  key,
  recordingIds: Array.from({ length: recordings }, (_, index) => `${key}-heard${index + 1}`),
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

  it("asks a recording whole or not at all", () => {
    const filled = fillCapsules({
      cap: 10,
      capsules: [capsule("a", 0, 6), capsule("b", 0, 6), capsule("c", 8)],
    });

    expect(filled.map(({ asked, capsule: { key } }) => [key, asked.length])).toStrictEqual([
      ["a", 6],
      ["c", 4],
    ]);
  });
});
