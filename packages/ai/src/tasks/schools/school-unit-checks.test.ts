import { describe, expect, it } from "vitest";
import { findUnitFlaws, joinSmallWords } from "./school-unit-checks";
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
        { asks: "Comparar e ordenar frações", example: null, inClass: true, lesson: 1 },
        {
          asks: "identificando frações equivalentes, sem regra de três",
          example: null,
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
      unit: withItem({
        parts: [{ asks: "Comparar e ordenar frações", example: null, inClass: true, lesson: 1 }],
      }),
    });

    expect(flaws.join(" ")).toContain("equivalentes");
  });

  it("never lets a requirement be turned around by the small word it lost", () => {
    const [entry] = unit.items;
    const [first] = entry?.parts ?? [];

    const split = (...asks: string[]) =>
      joinSmallWords({
        items,
        unit: withItem({
          parts: asks.map((one) => ({ asks: one, example: null, inClass: true, lesson: 1 })),
        }),
      });

    const joined = split(first?.asks ?? "", "identificando frações equivalentes", "regra de três");

    expect(joined.items[0]?.parts.map(({ asks }) => asks)).toStrictEqual([
      "Comparar e ordenar frações",
      "identificando frações equivalentes",
      "sem regra de três",
    ]);

    expect(findUnitFlaws({ items, unit: joined })).toStrictEqual([]);

    // A word that only looks like one of the text's isn't a quote of it.
    expect(
      findUnitFlaws({ items, unit: split("Comparar e ordenar frações", "em regra de três") }),
    ).not.toStrictEqual([]);
  });

  it("keeps an official example with the piece it explains", () => {
    const example = "For example, 3 boxes of 4 pens.";

    const multiply = [
      {
        code: "A",
        examples: null,
        explanation: null,
        text: `Multiply to solve problems. ${example}`,
      },
    ];

    const plan = (...parts: { asks: string; example: string | null }[]) =>
      findUnitFlaws({
        items: multiply,
        unit: withItem({
          code: "A",
          parts: parts.map((part) => ({ ...part, inClass: true, lesson: 1 })),
        }),
      });

    expect(plan({ asks: `Multiply to solve problems. ${example}`, example })).toStrictEqual([]);

    expect(
      plan({ asks: "Multiply to solve problems.", example: null }, { asks: example, example }).join(
        " ",
      ),
    ).toContain("only an example");
  });

  it("refuses a number no part holds", () => {
    const adding = [
      { code: "A", examples: null, explanation: null, text: "Add up to 20 without a line" },
    ];

    const asked = { asks: "Add up", example: null, inClass: true, lesson: 1 };

    const planned = joinSmallWords({
      items: adding,
      unit: withItem({ code: "A", parts: [asked, { ...asked, asks: "without a line" }] }),
    });

    expect(findUnitFlaws({ items: adding, unit: planned }).join(" ")).toContain('"to 20"');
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
          parts: [...parts, { asks: "Somar frações", example: null, inClass: true, lesson: null }],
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
