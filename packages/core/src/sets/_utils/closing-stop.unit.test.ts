import { describe, expect, it } from "vitest";
import { type PathItem } from "../../plans/path/path-items";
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
}: {
  boss?: PathItem;
  lessons?: number;
  number: number;
  phaseChallengesRequired?: boolean;
}) {
  const items = [
    ...Array.from({ length: lessons }, (_, index) => item({ key: `lesson:${index}` })),
    boss,
    item({ key: "lesson:later", phase: 1 }),
  ];

  const result = cutSet({ items });

  if (result.status !== "cut") {
    throw new Error("Expected a cut");
  }

  return getClosingStop({ cut: result.cut, items, number, phaseChallengesRequired })?.kind ?? null;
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

  it("leaves a goal's first set with lessons only, even at a phase's end", () => {
    expect(closing({ lessons: 3, number: 1 })).toBeNull();
  });
});
