import { describe, expect, it } from "vitest";
import { type LessonOrderView, type OrderEvidence } from "./lens-contract";
import {
  decideOrderAfterLesson,
  decideOrderFromSayings,
  resolveLessonOrder,
} from "./lesson-order-rules";

const DEFAULT: LessonOrderView = { basis: { kind: "default" }, setBy: null, value: "tryFirst" };

function runId(index: number) {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

function playLessons(
  overrides: ("explainFirst" | "tryFirst" | null)[],
  start: LessonOrderView = DEFAULT,
) {
  let current = start;
  let evidence: OrderEvidence = [];
  const flips: string[] = [];

  for (const [index, override] of overrides.entries()) {
    const decision = decideOrderAfterLesson({
      current,
      evidence,
      memoryEnabled: true,
      override,
      runId: runId(index),
    });

    evidence = decision?.evidence ?? evidence;

    if (decision?.flipTo) {
      flips.push(`${index}:${decision.flipTo}`);
      current = { basis: { kind: "evidence" }, setBy: "app", value: decision.flipTo };
    }
  }

  return { current, flips };
}

describe("the adaptive lesson order", () => {
  it.each([
    { flips: [], overrides: ["explainFirst", null, "explainFirst"] },
    {
      flips: ["3:explainFirst"],
      overrides: ["explainFirst", null, "explainFirst", "explainFirst"],
    },
    { flips: [], overrides: ["explainFirst", "explainFirst", null, null, "explainFirst"] },
    {
      flips: ["2:explainFirst", "5:tryFirst"],
      overrides: [
        "explainFirst",
        "explainFirst",
        "explainFirst",
        "tryFirst",
        "tryFirst",
        "tryFirst",
      ],
    },
  ] as const)(
    "flips after 3 of the last 4 lessons switched the same way, counting since the last change: $overrides",
    ({ flips, overrides }) => {
      expect(playLessons([...overrides]).flips).toStrictEqual(flips);
    },
  );

  it("never changes an order the learner picked or a saying set", () => {
    const picked: LessonOrderView = {
      basis: { kind: "pick" },
      setBy: "learner",
      value: "tryFirst",
    };

    expect(
      playLessons(["explainFirst", "explainFirst", "explainFirst", "explainFirst"], picked),
    ).toStrictEqual({ current: picked, flips: [] });
  });

  it("learns nothing with memory off and counts a run once", () => {
    const args = {
      current: DEFAULT,
      evidence: [],
      override: "explainFirst" as const,
      runId: runId(1),
    };

    expect(decideOrderAfterLesson({ ...args, memoryEnabled: false })).toBeNull();

    expect(
      decideOrderAfterLesson({
        ...args,
        evidence: [{ override: "explainFirst", runId: runId(1) }],
        memoryEnabled: true,
      }),
    ).toBeNull();
  });
});

describe("reading the stored order", () => {
  const row = { order: "explainFirst" as const, orderEvidence: [], orderSayingId: null };

  it("suspends what the app inferred while memory is off and keeps the learner's pick", () => {
    expect(
      resolveLessonOrder({
        memoryEnabled: false,
        row: { ...row, orderSetBy: "app" },
        sayingText: null,
      }),
    ).toStrictEqual(DEFAULT);

    expect(
      resolveLessonOrder({
        memoryEnabled: false,
        row: { ...row, orderSetBy: "learner" },
        sayingText: null,
      }),
    ).toStrictEqual({ basis: { kind: "pick" }, setBy: "learner", value: "explainFirst" });
  });
});

describe("an order from a saying", () => {
  const saying = { id: runId(9), updatedAt: new Date("2026-12-10") };
  const now = new Date("2026-12-18");

  it("locks as the learner's own and gives the default back when the saying goes", () => {
    const set = decideOrderFromSayings({
      now,
      orderEntry: { saying, value: "explainFirst" },
      row: { order: null, orderSayingId: null, orderSetAt: null, orderSetBy: null },
    });

    expect(set).toMatchObject({
      order: "explainFirst",
      orderSayingId: saying.id,
      orderSetBy: "learner",
    });

    expect(
      decideOrderFromSayings({
        now,
        orderEntry: null,
        row: {
          order: "explainFirst",
          orderSayingId: saying.id,
          orderSetAt: now,
          orderSetBy: "learner",
        },
      }),
    ).toMatchObject({ order: null, orderSayingId: null, orderSetBy: null });
  });

  it("respects a later manual pick but lets the saying replace an inferred order", () => {
    const orderEntry = { saying, value: "explainFirst" as const };

    const row = {
      order: "tryFirst" as const,
      orderSayingId: null,
      orderSetAt: new Date("2026-12-12"),
    };

    expect(
      decideOrderFromSayings({ now, orderEntry, row: { ...row, orderSetBy: "learner" } }),
    ).toBeNull();

    expect(
      decideOrderFromSayings({ now, orderEntry, row: { ...row, orderSetBy: "app" } }),
    ).toMatchObject({ order: "explainFirst", orderSayingId: saying.id, orderSetBy: "learner" });
  });
});
