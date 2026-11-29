import { describe, expect, it } from "vitest";
import {
  type DayWork,
  dayBlockRefSchema,
  getBlockScreen,
  isLessonLink,
  resolveDayBlock,
  toDayBlockRef,
} from "./day-block";

const LESSON = "766616a9-d57d-40b3-891f-067742f5837e";
const OTHER_LESSON = "c2f261a8-b154-47f5-ac96-a832828857c7";

function lesson(fields: Partial<DayWork> = {}): DayWork {
  return {
    areaId: null,
    chapterId: null,
    checkpoint: null,
    extra: false,
    fullReview: false,
    kind: "learn",
    lessonId: LESSON,
    mistakesOnly: false,
    planItemKey: `lesson:${LESSON}`,
    position: 0,
    refresh: false,
    reinforcement: false,
    weakest: false,
    ...fields,
  };
}

function mock(identity: DayWork["checkpoint"]): DayWork {
  return lesson({
    checkpoint: identity,
    kind: "checkpoint",
    lessonId: null,
    planItemKey: "mock:2020-10-09",
  });
}

describe("day work selected before a session exists", () => {
  it("routes unknown lesson readiness through the entry action while known work keeps its destination", () => {
    expect(getBlockScreen(lesson())).toBe("unknown");
    expect(getBlockScreen(lesson(), new Map([[LESSON, { status: "pending" }]]))).toBe("session");
    expect(getBlockScreen(lesson(), new Map([[LESSON, { status: "ready" }]]))).toBe("lesson");
    expect(getBlockScreen(lesson({ kind: "checkpoint" }))).toBe("challenge");
    expect(getBlockScreen(lesson({ kind: "produce" }))).toBe("essay");
  });

  it("plays a lesson by the state a read has for it, and a lesson the plan hasn't picked on the session screen", () => {
    const states = new Map([
      [LESSON, { status: "ready" }],
      [OTHER_LESSON, { status: "generating" }],
    ]);

    expect(getBlockScreen(lesson(), states)).toBe("lesson");
    expect(getBlockScreen(lesson({ lessonId: OTHER_LESSON }), states)).toBe("session");
    expect(getBlockScreen(lesson())).toBe("unknown");
    expect(getBlockScreen(lesson({ lessonId: null }))).toBe("session");
    expect(getBlockScreen(lesson({ kind: "review", lessonId: null }))).toBe("session");
  });

  it("resolves the same lesson after its position changes", () => {
    const ref = toDayBlockRef(lesson());
    const moved = lesson({ position: 2 });

    expect(resolveDayBlock({ blocks: [moved], ref })).toStrictEqual({
      block: moved,
      status: "resolved",
    });
  });

  it("opens a requested replay from an older client that omitted its returning reason", () => {
    const redo = lesson({ planItemKey: null, returning: "asked" });
    const ref = toDayBlockRef({ ...redo, returning: null });

    expect(resolveDayBlock({ blocks: [redo], ref })).toStrictEqual({
      block: redo,
      status: "resolved",
    });

    expect(resolveDayBlock({ blocks: [{ ...redo, position: 2 }], ref })).toStrictEqual({
      status: "gone",
    });
  });

  it("never substitutes a different lesson at the tapped position", () => {
    const changed = lesson({ lessonId: OTHER_LESSON, planItemKey: `lesson:${OTHER_LESSON}` });

    expect(resolveDayBlock({ blocks: [changed], ref: toDayBlockRef(lesson()) })).toStrictEqual({
      status: "gone",
    });
  });

  it("does not confuse regular teaching with a reinforcement or bonus copy", () => {
    const ref = toDayBlockRef(lesson());

    expect(
      resolveDayBlock({ blocks: [lesson({ reinforcement: true }), lesson({ extra: true })], ref }),
    ).toStrictEqual({ status: "gone" });
  });

  it("opens a phase's practice and Content's review, never the other bonus practice", () => {
    const practice = lesson({ extra: true, kind: "practice", lessonId: null, planItemKey: null });
    const phase = { ...practice, areaId: "phase:0", position: 1 };
    const review = { ...practice, position: 2, refresh: true };
    const blocks = [practice, phase, review];

    expect(
      resolveDayBlock({ blocks, ref: dayBlockRefSchema.parse(toDayBlockRef(phase)) }),
    ).toStrictEqual({ block: phase, status: "resolved" });

    expect(
      resolveDayBlock({ blocks, ref: dayBlockRefSchema.parse(toDayBlockRef(review)) }),
    ).toStrictEqual({ block: review, status: "resolved" });
  });

  it("requires the tap to identify Content's review", () => {
    const ref = toDayBlockRef(lesson());

    const sent = {
      ...ref,
      flags: {
        extra: false,
        fullReview: false,
        mistakesOnly: false,
        reinforcement: false,
        weakest: false,
      },
    };

    expect(dayBlockRefSchema.safeParse(sent).success).toBe(false);
  });

  it("keeps a review offered during mock preparation distinct from the usual review at the same position", () => {
    const usual = lesson({ kind: "review", lessonId: null, planItemKey: null });
    const offered = { ...usual, mockPreparationReview: true };

    expect(resolveDayBlock({ blocks: [offered], ref: toDayBlockRef(usual) })).toStrictEqual({
      status: "gone",
    });

    expect(resolveDayBlock({ blocks: [usual], ref: toDayBlockRef(offered) })).toStrictEqual({
      status: "gone",
    });
  });

  it("refuses ambiguous repeated work instead of choosing the first row", () => {
    expect(
      resolveDayBlock({
        blocks: [lesson(), lesson({ position: 1 })],
        ref: toDayBlockRef(lesson()),
      }),
    ).toStrictEqual({ status: "ambiguous" });
  });

  it("requires the announced exam day and length, including a known nullable day", () => {
    const checkpoint = {
      kind: "weekly" as const,
      mock: true,
      mockIdentity: { day: null, fullLength: false },
      phase: 0,
      rematch: false,
    };

    const original = mock(checkpoint);
    const ref = toDayBlockRef(original);

    expect(resolveDayBlock({ blocks: [original], ref })).toStrictEqual({
      block: original,
      status: "resolved",
    });

    expect(
      dayBlockRefSchema.safeParse({ ...ref, checkpoint: { ...checkpoint, mockIdentity: null } })
        .success,
    ).toBe(false);

    expect(
      resolveDayBlock({
        blocks: [mock({ ...checkpoint, mockIdentity: { day: null, fullLength: true } })],
        ref,
      }),
    ).toStrictEqual({ status: "gone" });
  });
});

describe("written lesson links", () => {
  it.each([
    {
      current: true,
      expected: true,
      id: "block",
      saved: true,
      screen: "lesson",
      status: "pending",
      waitReason: null,
    },
    {
      current: true,
      expected: true,
      id: "block",
      saved: true,
      screen: "lesson",
      status: "active",
      waitReason: null,
    },
    {
      current: false,
      expected: false,
      id: "block",
      saved: true,
      screen: "lesson",
      status: "pending",
      waitReason: null,
    },
    {
      current: true,
      expected: false,
      saved: true,
      screen: "lesson",
      status: "pending",
      waitReason: null,
    },
    {
      current: true,
      expected: true,
      saved: false,
      screen: "lesson",
      status: "pending",
      waitReason: null,
    },
    {
      current: true,
      expected: false,
      id: "block",
      saved: true,
      screen: "unknown",
      status: "pending",
      waitReason: null,
    },
    {
      current: true,
      expected: false,
      id: "block",
      saved: true,
      screen: "lesson",
      status: "completed",
      waitReason: null,
    },
    {
      current: true,
      expected: false,
      id: "block",
      saved: true,
      screen: "lesson",
      status: "pending",
      waitReason: "lessons",
    },
  ] as const)(
    "decides $status/$screen on current=$current saved=$saved",
    ({ current, expected, id, saved, screen, status, waitReason }) => {
      expect(
        isLessonLink({
          block: { id, kind: "learn", lessonId: LESSON, screen, status, waitReason },
          current,
          saved,
        }),
      ).toBe(expected);
    },
  );
});
