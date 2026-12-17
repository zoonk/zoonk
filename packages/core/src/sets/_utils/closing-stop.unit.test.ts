import { describe, expect, it } from "vitest";
import { type PathItem } from "../../plans/path/path-items";
import { type PracticeAmount } from "../../plans/path/plan-state";
import { getClosingStop } from "./closing-stop";
import { cutSet } from "./cut-set";

function item(attrs: Partial<PathItem> & { key: string }): PathItem {
  return {
    chapterId: "chapter-a",
    id: attrs.key,
    kind: "lesson",
    lessonId: attrs.key,
    lessons: null,
    phase: 0,
    skillId: "skill-a",
    status: "todo",
    title: attrs.key,
    ...attrs,
  };
}

const BOSS = item({ chapterId: null, key: "boss:0", kind: "boss", lessonId: null, skillId: null });

function closing({
  boss = BOSS,
  lessons = 6,
  number,
  phaseChallengesRequired = true,
  practice = "usual",
  studied = 0,
  studiedSets,
}: {
  boss?: PathItem;
  lessons?: number;
  number: number;
  phaseChallengesRequired?: boolean;
  practice?: PracticeAmount;
  /** Lessons the learner studied before the goal had any set, as on a plan laid out on dates. */
  studied?: number;
  studiedSets?: number;
}) {
  const items = [
    ...Array.from({ length: studied }, (_, index) =>
      item({ key: `lesson:studied-${index}`, status: "done" }),
    ),
    ...Array.from({ length: lessons }, (_, index) => item({ key: `lesson:${index}` })),
    boss,
    item({ key: "lesson:later", phase: 1 }),
  ];

  const result = cutSet({ items });

  if (result.status !== "cut") {
    throw new Error("Expected a cut");
  }

  const stop = getClosingStop({
    cut: result.cut,
    items,
    number,
    phaseChallengesRequired,
    practice,
    studiedSets,
  });

  return stop?.kind ?? null;
}

describe(getClosingStop, () => {
  it.each([
    [1, null],
    [2, "practice"],
    [3, "trickster"],
    [4, "practice"],
    [6, "trickster"],
  ])("closes set %i with %s", (number, kind) => {
    expect(closing({ number })).toBe(kind);
  });

  it("leaves the practice and the short fight out when the learner took practice out", () => {
    expect([2, 3, 4, 6].map((number) => closing({ number, practice: "off" }))).toStrictEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  it("closes every second studied set when the learner wants less practice", () => {
    expect([2, 3, 4, 5, 6].map((number) => closing({ number, practice: "less" }))).toStrictEqual([
      "practice",
      null,
      "practice",
      null,
      "trickster",
    ]);
  });

  it("still ends a phase with its challenge whatever the practice", () => {
    expect(closing({ lessons: 3, number: 2, practice: "off" })).toBe("phaseEvent");
    expect(closing({ lessons: 3, number: 3, practice: "less" })).toBe("phaseEvent");
  });

  it("closes the first set of a goal that was already studied like any other set", () => {
    expect(closing({ number: 1, studied: 2 })).toBe("practice");
    expect(closing({ lessons: 2, number: 1, studied: 4 })).toBe("phaseEvent");
  });

  it("closes the set that holds its phase's last lessons with the phase's challenge", () => {
    expect(closing({ lessons: 3, number: 2 })).toBe("phaseEvent");
    expect(closing({ lessons: 3, number: 3 })).toBe("phaseEvent");
    expect(closing({ lessons: 4, number: 5 })).toBe("phaseEvent");
  });

  it("keeps the practice or the Trickster where the phase's challenge isn't the learner's to play", () => {
    expect(closing({ lessons: 3, number: 2, phaseChallengesRequired: false })).toBe("practice");
    expect(closing({ lessons: 3, number: 3, phaseChallengesRequired: false })).toBe("trickster");
    expect(closing({ boss: { ...BOSS, status: "done" }, lessons: 3, number: 2 })).toBe("practice");
    expect(closing({ boss: { ...BOSS, phase: 1 }, lessons: 3, number: 2 })).toBe("practice");
  });

  it("brings the Trickster on every third set the learner studied, not on a set they skipped whole", () => {
    expect(closing({ number: 4, studiedSets: 2 })).toBe("trickster");
    expect(closing({ number: 3, studiedSets: 1 })).toBe("practice");
    expect(closing({ number: 9, studiedSets: 5 })).toBe("trickster");
  });

  it("ends a language unit with its call, after the phase's own challenge", () => {
    const call = item({ key: "call:chapter-a", kind: "checkpoint", lessonId: null, skillId: null });
    const lessons = [item({ key: "lesson:0" }), item({ key: "lesson:1" })];
    const later = item({ chapterId: "chapter-b", key: "lesson:later" });
    const result = cutSet({ items: [...lessons, call, later, BOSS] });

    if (result.status !== "cut") {
      throw new Error("Expected a cut");
    }

    const close = (input: { items: PathItem[]; phaseChallengesRequired?: boolean }) =>
      getClosingStop({
        cut: result.cut,
        number: 2,
        phaseChallengesRequired: true,
        practice: "usual",
        ...input,
      });

    expect(close({ items: [...lessons, call, later, BOSS] })).toStrictEqual({
      event: call,
      kind: "phaseEvent",
    });

    expect(close({ items: [...lessons, call, BOSS] })).toStrictEqual({
      event: BOSS,
      kind: "phaseEvent",
    });

    expect(
      close({ items: [...lessons, call, later, BOSS], phaseChallengesRequired: false }),
    ).toStrictEqual({ kind: "practice" });

    expect(close({ items: [...lessons, { ...call, status: "done" }, later, BOSS] })).toStrictEqual({
      kind: "practice",
    });

    expect(
      close({ items: [...lessons, item({ key: "lesson:2" }), call, later, BOSS] }),
    ).toStrictEqual({ kind: "practice" });
  });

  it("leaves a goal's first set with lessons only, even at a phase's end", () => {
    expect(closing({ lessons: 3, number: 1 })).toBeNull();
  });
});
