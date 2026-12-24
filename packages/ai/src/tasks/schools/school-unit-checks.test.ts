import { describe, expect, it } from "vitest";
import { findUnitFlaws } from "./school-unit-checks";
import { type SchoolUnit } from "./school-unit-schema";

const items = [
  {
    code: "M6.1",
    examples: null,
    explanation: null,
    text: "Comparar e ordenar frações, identificando frações equivalentes, sem regra de três.",
  },
];

const lesson = {
  canDo: "Comparar frações",
  description: "Compara frações com tiras",
  minutes: 5,
  skills: ["Comparar frações"],
  title: "Qual é maior?",
};

const unit: SchoolUnit = {
  description: "Frações",
  items: [
    {
      code: "M6.1",
      parts: [
        { asks: "Comparar e ordenar frações", inClass: true, lesson: 1 },
        {
          asks: "identificando frações equivalentes, sem regra de três",
          inClass: false,
          lesson: 1,
        },
      ],
      skills: ["Comparar frações"],
    },
  ],
  lessons: [lesson],
  sources: [],
  title: "Frações",
};

function withItem(item: Partial<SchoolUnit["items"][number]>): SchoolUnit {
  return { ...unit, items: unit.items.map((entry) => ({ ...entry, ...item })) };
}

describe(findUnitFlaws, () => {
  it("accepts a unit that gives every piece of the text and every skill a home", () => {
    expect(findUnitFlaws({ items, unit })).toStrictEqual([]);
  });

  it("refuses a unit that loses an item or a piece of its text", () => {
    expect(findUnitFlaws({ items, unit: { ...unit, items: [] } })).not.toStrictEqual([]);

    const flaws = findUnitFlaws({
      items,
      unit: withItem({ parts: [{ asks: "Comparar e ordenar frações", inClass: true, lesson: 1 }] }),
    });

    expect(flaws.join(" ")).toContain("equivalentes");
  });

  it("refuses a piece nobody teaches and one that isn't the official text", () => {
    const parts = unit.items[0]?.parts ?? [];

    expect(
      findUnitFlaws({
        items,
        unit: withItem({ parts: parts.map((part) => ({ ...part, inClass: false, lesson: null })) }),
      }).join(" "),
    ).toContain("no lesson and no class");

    expect(
      findUnitFlaws({
        items,
        unit: withItem({
          parts: [...parts, { asks: "Somar frações", inClass: true, lesson: null }],
        }),
      }).join(" "),
    ).toContain("isn't copied");
  });

  it("refuses a skill of an item that no lesson for it teaches", () => {
    const flaws = findUnitFlaws({
      items,
      unit: withItem({ skills: ["Comparar frações", "Reconhecer frações equivalentes"] }),
    });

    expect(flaws.join(" ")).toContain("Reconhecer frações equivalentes");
  });
});
