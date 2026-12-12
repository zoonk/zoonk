import { describe, expect, it } from "vitest";
import { cutSet, withoutCut } from "../../sets/_utils/cut-set";
import { weighGraphByAreaShares } from "./area-shares";
import { type BuildPathInput, buildPath } from "./build-path";
import { parsePlanSettings } from "./plan-state";

function exam(focusAreas: string[] = []): BuildPathInput {
  const skills = ["A", "B"].flatMap((area) =>
    Array.from({ length: area === "A" ? 6 : 18 }, (_, i) => ({
      area,
      lessons: 9,
      name: area + i,
      phase: 0,
      skillId: area + i,
      weight: null,
    })),
  );

  return {
    goal: { kind: "exam" },
    graph: weighGraphByAreaShares({
      graph: { phases: [{ milestone: null, name: "Exam" }], skills },
      shares: new Map([
        ["A", 0.75],
        ["B", 0.25],
      ]),
    }),
    items: [],
    lessons: skills.flatMap(({ skillId }) =>
      Array.from({ length: 9 }, (_, i) => ({
        chapterId: skillId,
        lessonId: `${skillId}/${i}`,
        minutes: 4,
        skillIds: [skillId],
        title: `${skillId}/${i}`,
      })),
    ),
    prerequisites: new Map(),
    readiness: new Map(),
    settings: parsePlanSettings({ focusAreas }),
  };
}

function firstSets(input: BuildPathInput) {
  const { items } = buildPath(input);
  const order: string[] = [];

  const study = (left: Parameters<typeof cutSet>[0]["items"]) => {
    const next = cutSet({ items: left, prerequisites: input.prerequisites });

    if (next.status === "cut" && order.length < 48) {
      order.push(...next.cut.lessons.map((lesson) => lesson.skillId ?? ""));
      study(withoutCut({ cut: next.cut, items: left }));
    }
  };

  study(items);
  return order;
}

describe("exam lesson sets", () => {
  it("follows the score split even when the lighter subject has three times the syllabus", () => {
    const order = firstSets(exam());

    expect(order.filter((id) => id.startsWith("A"))).toHaveLength(36);

    for (const [index] of order.entries()) {
      const count = order.slice(0, index + 1).filter((id) => id.startsWith("A")).length;

      expect(Math.abs(count - (index + 1) * 0.75)).toBeLessThanOrEqual(3);
    }
  });

  it("moves a new focus up without exhausting it before any other subject", () => {
    const lighter = firstSets(exam(["B"]));

    expect(lighter[0]).toBe("B0");
    expect(lighter.filter((id) => id.startsWith("B"))).toHaveLength(18);

    const heavier = firstSets(exam(["A"]));

    expect(heavier[0]).toBe("A0");
    expect(heavier.filter((id) => id.startsWith("A"))).toHaveLength(42);
  });

  it("changes the next set when switching focus after studying both subjects", () => {
    const input = exam();

    const items = buildPath(input).items.map((item, position) => ({
      ...item,
      id: item.key,
      position,
      status: position < 12 ? ("done" as const) : item.status,
      titleSnapshot: item.title,
    }));

    const next = (area: string) => firstSets({ ...exam([area]), items }).slice(0, 3);

    expect(next("B")).toStrictEqual(["B0", "B0", "B0"]);
    expect(next("A")).toStrictEqual(["A1", "A1", "A1"]);
  });

  it("finishes the cross-subject prerequisite before the first focused set", () => {
    const order = firstSets({
      ...exam(["B"]),
      prerequisites: new Map(Array.from({ length: 18 }, (_, i) => [`B${i}`, ["A0"]])),
    });

    expect(order.filter((id) => id === "A0")).toHaveLength(9);
    expect(order.lastIndexOf("A0")).toBeLessThan(order.indexOf("B0"));
  });
});
