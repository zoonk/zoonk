import { describe, expect, it } from "vitest";
import { getVerdictCount } from "./verdict-count";

const MISS = { expected: null, isCorrect: false, keyPoints: null } as const;
const firstTry = false;

describe(getVerdictCount, () => {
  it("counts the key points a written answer met", () => {
    const count = getVerdictCount({
      answer: { kind: "typedAnswer", text: "Light" },
      firstTry,
      result: {
        ...MISS,
        keyPoints: [
          { met: true, text: "Light excites the electron" },
          { met: false, text: "The electron falls back" },
          { met: true, text: "The fall gives off a photon" },
        ],
      },
    });

    expect(count).toStrictEqual({ right: 2, total: 3 });
  });

  it("counts the first try on each card before and after resuming a match", () => {
    const result = {
      ...MISS,
      expected: {
        answer: { kind: "assignment", pairs: { mon: "mon", thu: "thu", tue: "tue", wed: "wed" } },
        kind: "interaction",
      },
    } as const;

    const links = [
      { from: "mon", to: "tue" },
      { from: "mon", to: "wed" },
      { from: "wed", to: "thu" },
      ...["mon", "tue", "wed", "thu"].map((from) => ({ from, to: from })),
    ];

    const live = getVerdictCount({
      answer: { answer: { kind: "links", links }, kind: "activity" },
      firstTry: true,
      result,
    });

    const resumed = getVerdictCount({
      answer: {
        answer: { kind: "assignment", pairs: { mon: "tue", thu: "thu", tue: "tue", wed: "thu" } },
        kind: "activity",
      },
      firstTry: true,
      result,
    });

    const credited = getVerdictCount({
      answer: { answer: { kind: "links", links }, kind: "activity" },
      firstTry: true,
      result: { ...result, isCorrect: true },
    });

    expect(live).toStrictEqual({ right: 2, total: 4 });
    expect(resumed).toStrictEqual(live);
    expect(credited).toBeNull();
  });

  it("has no count for a board that marks each part", () => {
    const count = getVerdictCount({
      answer: {
        answer: { kind: "assignment", pairs: { ice: "new", iron: "new", wood: "same" } },
        kind: "activity",
      },
      firstTry,
      result: {
        ...MISS,
        expected: {
          answer: { kind: "assignment", pairs: { ice: "same", iron: "new", wood: "new" } },
          kind: "interaction",
        },
      },
    });

    expect(count).toBeNull();
  });

  it("has no count when every key point is there and the miss is in the form", () => {
    const count = getVerdictCount({
      answer: { kind: "typedAnswer", text: "It show the cloud" },
      firstTry,
      result: {
        ...MISS,
        keyPoints: [
          { met: true, text: "Light excites the electron" },
          { met: true, text: "The electron falls back" },
        ],
      },
    });

    expect(count).toBeNull();
  });

  it("has no count for a right answer or an answer with one part", () => {
    const answer = { answer: { kind: "numeric", value: 4 }, kind: "activity" } as const;
    const expected = { kind: "numeric", value: 3 } as const;

    expect(getVerdictCount({ answer, firstTry, result: { ...MISS, expected } })).toBeNull();

    expect(
      getVerdictCount({
        answer: { kind: "typedAnswer", text: "Light" },
        firstTry,
        result: { ...MISS, isCorrect: true, keyPoints: [{ met: true, text: "Light" }] },
      }),
    ).toBeNull();
  });
});
