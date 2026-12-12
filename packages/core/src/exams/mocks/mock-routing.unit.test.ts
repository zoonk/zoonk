import { describe, expect, it } from "vitest";
import { type MockCandidate } from "./mock-plan";
import { toRouting } from "./mock-routing";

function text(id: string, difficulty: number): MockCandidate[] {
  return [0, 1].map((position) => ({
    answered: false,
    area: null,
    difficulty,
    itemFormat: "multipleChoice",
    itemId: `${id}${position}`,
    set: { id, position, size: 2 },
    skillId: "skill",
  }));
}

function single(id: string, difficulty: number): MockCandidate {
  return {
    answered: false,
    area: null,
    difficulty,
    itemFormat: "multipleChoice",
    itemId: id,
    skillId: "skill",
  };
}

describe(toRouting, () => {
  it("keeps each subject's share in both routes when difficulties tie", () => {
    // The section's pool arrives mixed by subject, as orderNewFirst and the subject shares order it.
    const pool: MockCandidate[] = Array.from({ length: 12 }, (_, index) =>
      ["Info", "Expression"].map((area) => ({
        answered: false,
        area,
        difficulty: 0,
        itemFormat: "trueFalse" as const,
        itemId: `${area}-${index}`,
        skillId: area,
      })),
    ).flat();

    const routes = toRouting({ pool, wanted: 10 });

    expect(routes.easier.filter((id) => id.startsWith("Info"))).toHaveLength(5);
    expect(routes.harder.filter((id) => id.startsWith("Info"))).toHaveLength(5);
    expect(routes.easier.filter((id) => id.startsWith("Expression"))).toHaveLength(5);
    expect(routes.harder.filter((id) => id.startsWith("Expression"))).toHaveLength(5);
    expect(new Set([...routes.easier, ...routes.harder]).size).toBe(20);
  });

  it("fills both routes with unseen questions before the oldest repeats", () => {
    const pool: MockCandidate[] = [1, 2, 3, 4, 5].map((difficulty, index) => ({
      answered: false,
      area: null,
      difficulty,
      itemFormat: "trueFalse",
      itemId: String(index),
      skillId: "skill",
      ...(index >= 2 && { lastMockUse: index }),
    }));

    const routes = toRouting({ pool, wanted: 2 });

    expect([...routes.easier, ...routes.harder].toSorted()).toStrictEqual(["0", "1", "2", "3"]);
  });

  it.each([0, 3, 12])("keeps both routes disjoint with %i candidates", (size) => {
    const pool: MockCandidate[] = Array.from({ length: size }, (_, index) => ({
      answered: false,
      area: null,
      difficulty: index,
      itemFormat: "trueFalse" as const,
      itemId: String(index),
      skillId: "skill",
    }));

    const routes = toRouting({ pool, wanted: 4 });

    expect(routes.easier).toHaveLength(Math.min(4, Math.floor(size / 2)));
    expect(routes.harder).toHaveLength(Math.min(4, Math.floor(size / 2)));
    expect(routes.easier.some((id) => routes.harder.includes(id))).toBe(false);
  });

  it("asks a text's questions whole, in order and in one route", () => {
    const routes = toRouting({
      pool: [
        ...text("p0", 0),
        ...text("p1", 1),
        ...text("p2", 2),
        single("s0", 0),
        single("s1", 2),
      ],
      wanted: 3,
    });

    for (const route of [routes.easier, routes.harder]) {
      expect(route).toHaveLength(3);

      for (const id of ["p0", "p1", "p2"]) {
        const asked = route.filter((item) => item.startsWith(id));

        expect(asked.length === 0 || asked.join(",") === `${id}0,${id}1`).toBe(true);
      }
    }

    expect(routes.easier.some((id) => routes.harder.includes(id))).toBe(false);
  });

  it("keeps two full routes when the easiest questions would leave a text unsplittable", () => {
    const routes = toRouting({
      pool: [...text("a", 0.5), ...text("b", 1), single("s0", 0), single("s1", 0)],
      wanted: 3,
    });

    expect([routes.easier.length, routes.harder.length]).toStrictEqual([3, 3]);
  });

  it("keeps the section's format mix in both routes when one format is harder", () => {
    const pool: MockCandidate[] = Array.from({ length: 12 }, (_, index) => ({
      answered: false,
      area: null,
      difficulty: index,
      format: index < 6 ? "choice" : "numeric",
      itemFormat: index < 6 ? ("multipleChoice" as const) : ("numeric" as const),
      itemId: String(index),
      skillId: "skill",
    }));

    const routes = toRouting({
      pool,
      quotas: new Map([
        ["choice", 3],
        ["numeric", 3],
      ]),
      wanted: 6,
    });

    for (const route of [routes.easier, routes.harder]) {
      expect(route.filter((id) => Number(id) < 6)).toHaveLength(3);
      expect(route.filter((id) => Number(id) >= 6)).toHaveLength(3);
    }
  });
});
