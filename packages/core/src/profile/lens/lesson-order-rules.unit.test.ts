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

/** Plays finished lessons one after another, each switched early to `override` or kept. */
function play(overrides: ("explainFirst" | "tryFirst" | null)[], start: LessonOrderView = DEFAULT) {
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
  it("flips the default after 3 of the last 4 lessons were switched the same way, from the next lesson", () => {
    expect(play(["explainFirst", null, "explainFirst"]).flips).toStrictEqual([]);

    expect(play(["explainFirst", null, "explainFirst", "explainFirst"]).flips).toStrictEqual([
      "3:explainFirst",
    ]);
  });

  it("counts only the last 4 lessons", () => {
    expect(play(["explainFirst", "explainFirst", null, null, "explainFirst"]).flips).toStrictEqual(
      [],
    );
  });

  it("flips an order the app set back the other way, counting only lessons since the change", () => {
    const { flips } = play([
      "explainFirst",
      "explainFirst",
      "explainFirst",
      "tryFirst",
      "tryFirst",
      "tryFirst",
    ]);

    expect(flips).toStrictEqual(["2:explainFirst", "5:tryFirst"]);
  });

  it("never changes an order the learner picked or a saying set", () => {
    const picked: LessonOrderView = {
      basis: { kind: "pick" },
      setBy: "learner",
      value: "tryFirst",
    };

    expect(
      play(["explainFirst", "explainFirst", "explainFirst", "explainFirst"], picked),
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
      row: { order: null, orderSayingId: null, orderSetAt: null },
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
        row: { order: "explainFirst", orderSayingId: saying.id, orderSetAt: now },
      }),
    ).toMatchObject({ order: null, orderSayingId: null, orderSetBy: null });
  });

  it("leaves a pick the learner made after writing the saying", () => {
    expect(
      decideOrderFromSayings({
        now,
        orderEntry: { saying, value: "explainFirst" },
        row: { order: "tryFirst", orderSayingId: null, orderSetAt: new Date("2026-12-12") },
      }),
    ).toBeNull();
  });
});
