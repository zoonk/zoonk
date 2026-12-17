import { describe, expect, it } from "vitest";
import { type PathItem } from "./path-item";
import { listHiddenPractices, passHiddenPractices } from "./practice-choice";

const TODAY = new Date("2026-09-30T00:00:00Z");

type Row = Pick<PathItem, "facts" | "id" | "key" | "kind" | "lessons" | "stage" | "status">;

function row(key: string, kind: PathItem["kind"], status: PathItem["status"] = "todo"): Row {
  return { facts: null, id: key, key, kind, lessons: null, stage: 1, status };
}

/** One stage of three blocks of two lessons: practice, practice, then the Trickster's fight. */
const STAGE = [
  row("a1", "lesson", "done"),
  row("a2", "lesson", "done"),
  row("practice:a1", "practice"),
  row("b1", "lesson"),
  row("b2", "lesson"),
  row("practice:b1", "practice"),
  row("c1", "lesson"),
  row("c2", "lesson"),
  row("boss:1", "boss"),
];

function hidden(amount: "less" | "more" | "off" | "usual", until: string | null = null) {
  return [
    ...listHiddenPractices({
      items: STAGE,
      settings: { practice: { amount, until } },
      startedItemIds: new Set(),
      today: TODAY,
    }),
  ];
}

describe(listHiddenPractices, () => {
  it("leaves every block practice out with practice off, and never the stage's fight", () => {
    expect(hidden("off")).toStrictEqual(["practice:a1", "practice:b1"]);
  });

  it("keeps the practice after a stage's second block with less practice", () => {
    expect(hidden("less")).toStrictEqual(["practice:a1"]);
  });

  it("keeps every practice with the usual or more", () => {
    expect(hidden("usual")).toStrictEqual([]);
    expect(hidden("more")).toStrictEqual([]);
  });

  it("brings practice back once the day the choice held until is over", () => {
    expect(hidden("off", "2026-09-30")).toHaveLength(2);
    expect(hidden("off", "2026-09-29")).toStrictEqual([]);
  });

  it("keeps a practice that started or is over", () => {
    const items = STAGE.map((item) =>
      item.key === "practice:a1" ? { ...item, status: "done" as const } : item,
    );

    const left = listHiddenPractices({
      items,
      settings: { practice: { amount: "off", until: null } },
      startedItemIds: new Set(["practice:b1"]),
      today: TODAY,
    });

    expect([...left]).toStrictEqual([]);
  });
});

describe(passHiddenPractices, () => {
  it("passes over a hidden practice so the next stop is the block's next lesson", () => {
    const items = passHiddenPractices({ hidden: new Set(["practice:a1"]), items: STAGE });

    expect(items.find((item) => item.status === "todo")?.key).toBe("b1");
  });
});
