import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { type ActiveLearnBlock } from "../../plans/_utils/up-next-item";
import { type MapItem, type MapNode, buildGoalMapAreas } from "./goal-map-areas";

const CHAPTERS = [randomUUID(), randomUUID()];

function node({ areaId, phase }: { areaId: string; phase: number }): MapNode {
  const skillId = randomUUID();

  return {
    areaId,
    phase,
    skill: {
      description: null,
      fading: false,
      name: skillId,
      prerequisiteIds: [],
      retrievability: null,
      skillId,
      state: "new",
    },
    title: areaId,
  };
}

function lesson({
  phase,
  status = "todo",
  written = true,
}: {
  phase: number;
  status?: MapItem["status"];
  written?: boolean;
}): MapItem {
  return {
    chapterId: written ? (CHAPTERS[phase] ?? null) : null,
    id: randomUUID(),
    kind: "lesson",
    lessonId: written ? randomUUID() : null,
    phase,
    skillIds: [],
    status,
  };
}

const PHASES = [
  { kind: "learn" as const, name: "Basics" },
  { kind: "learn" as const, name: "Practice" },
];

function build(
  items: MapItem[],
  { activeBlocks = [] }: { activeBlocks?: ActiveLearnBlock[] } = {},
) {
  return buildGoalMapAreas({
    activeBlocks,
    areaDetails: new Map(),
    items,
    nodes: [node({ areaId: "phase:0", phase: 0 }), node({ areaId: "phase:1", phase: 1 })],
    phaseChallengesRequired: true,
    phases: PHASES,
  });
}

describe(buildGoalMapAreas, () => {
  it("is in the plan's current phase, the earliest with a lesson left", () => {
    const items = [lesson({ phase: 0, written: false }), lesson({ phase: 1 })];
    const map = build(items);

    expect(map.phases.map((phase) => phase.state)).toStrictEqual(["current", "upcoming"]);
    expect(map.areas.filter((area) => area.current).map((area) => area.phase)).toStrictEqual([1]);
  });

  it("puts the learner where the lesson they started is, even in the next phase", () => {
    const ahead = lesson({ phase: 1 });
    const items = [lesson({ phase: 0 }), ahead];

    const map = build(items, {
      activeBlocks: [{ lessonId: ahead.lessonId, planItemId: ahead.id }],
    });

    expect(map.upNextItemId).toBe(ahead.id);
    expect(map.phases.map((phase) => phase.state)).toStrictEqual(["current", "upcoming"]);
    expect(map.areas.filter((area) => area.current).map((area) => area.phase)).toStrictEqual([1]);
  });

  it("counts a phase when its remaining path lessons are done", () => {
    const map = build([
      lesson({ phase: 0, status: "done" }),
      lesson({ phase: 0, status: "skipped" }),
      lesson({ phase: 1 }),
    ]);

    expect(map.phases.map((phase) => phase.state)).toStrictEqual(["done", "current"]);
    expect(map.areas.find((area) => area.phase === 0)?.state).toBe("done");
  });

  it("reads every phase done once everything is done, as Plan does", () => {
    const map = build([lesson({ phase: 0, status: "done" }), lesson({ phase: 1, status: "done" })]);

    expect(map.phases.map((phase) => phase.state)).toStrictEqual(["done", "done"]);
    expect(map.areas.some((area) => area.current)).toBe(false);
  });

  it("shows a phase with no items as upcoming", () => {
    const map = build([lesson({ phase: 0 })]);

    expect(map.phases.map((phase) => phase.state)).toStrictEqual(["current", "upcoming"]);
  });
});
