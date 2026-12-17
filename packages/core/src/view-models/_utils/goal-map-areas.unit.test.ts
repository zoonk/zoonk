import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { type ActiveLearnBlock } from "../../plans/_utils/up-next-item";
import { type MapItem, buildGoalMapAreas } from "./goal-map-areas";

const CHAPTERS = [randomUUID(), randomUUID()];

function lesson({
  chapter,
  status = "todo",
}: {
  chapter: number;
  status?: MapItem["status"];
}): MapItem {
  return {
    chapterId: CHAPTERS[chapter] ?? null,
    id: randomUUID(),
    kind: "lesson",
    lessonId: randomUUID(),
    skillId: null,
    skillIds: [],
    status,
  };
}

function build(
  items: MapItem[],
  { activeBlocks = [] }: { activeBlocks?: ActiveLearnBlock[] } = {},
) {
  return buildGoalMapAreas({ activeBlocks, areaDetails: new Map(), items, nodes: [] });
}

describe(buildGoalMapAreas, () => {
  it("is in the chapter of the first lesson left", () => {
    const { areas } = build([lesson({ chapter: 0 }), lesson({ chapter: 1 })]);

    expect(areas.map((area) => area.state)).toStrictEqual(["current", "upcoming"]);
  });

  it("puts the learner where the lesson they started is, even in a later chapter", () => {
    const ahead = lesson({ chapter: 1 });

    const map = build([lesson({ chapter: 0 }), ahead], {
      activeBlocks: [{ lessonId: ahead.lessonId, planItemId: ahead.id }],
    });

    expect(map.upNextItemId).toBe(ahead.id);
    expect(map.areas.map((area) => area.state)).toStrictEqual(["upcoming", "current"]);
  });

  it("counts a chapter done once the lessons the learner kept are", () => {
    const { areas } = build([
      lesson({ chapter: 0, status: "done" }),
      lesson({ chapter: 0, status: "skipped" }),
      lesson({ chapter: 1 }),
    ]);

    expect(areas.map((area) => area.state)).toStrictEqual(["done", "current"]);
  });

  it("has no current chapter once everything is done, as Plan does", () => {
    const { areas } = build([
      lesson({ chapter: 0, status: "done" }),
      lesson({ chapter: 1, status: "done" }),
    ]);

    expect(areas.map((area) => area.state)).toStrictEqual(["done", "done"]);
  });
});
