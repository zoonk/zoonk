import { describe, expect, it } from "vitest";
import { fromIsoDate } from "./plan-calendar";
import { type PlannedItem } from "./plan-items";
import { parsePlanGraph } from "./plan-state";
import { summarizePlan } from "./summarize-plan";

function lesson({
  day,
  phase,
  status = "todo",
}: {
  day: string;
  phase: number;
  status?: PlannedItem["status"];
}): PlannedItem {
  return {
    chapterId: null,
    completedAt: status === "todo" ? null : fromIsoDate(day),
    id: null,
    key: `lesson:${phase}:${day}`,
    kind: "lesson",
    lessonId: `${phase}-${day}`,
    minutes: 10,
    phase,
    scheduledFor: fromIsoDate(day),
    skillId: null,
    status,
    titleSnapshot: `Lesson ${phase} ${day}`,
  };
}

describe(summarizePlan, () => {
  it("starts a phase after the ones before it, not after one a test-out finished early", () => {
    const graph = parsePlanGraph({
      phases: [
        { milestone: null, name: "UX process" },
        { milestone: null, name: "Portfolio" },
        { milestone: null, name: "Job search" },
      ],
    });

    const { phases } = summarizePlan({
      graph,
      items: [
        lesson({ day: "2026-10-14", phase: 0 }),
        lesson({ day: "2026-10-31", phase: 0 }),
        lesson({ day: "2026-10-14", phase: 1, status: "testedOut" }),
        lesson({ day: "2026-11-01", phase: 2 }),
        lesson({ day: "2026-11-20", phase: 2 }),
      ],
      scheduleStart: fromIsoDate("2026-10-14"),
      windows: [],
    });

    expect(
      phases.map(({ endDate, name, startDate }) => ({ endDate, name, startDate })),
    ).toStrictEqual([
      { endDate: "2026-10-31", name: "UX process", startDate: "2026-10-14" },
      { endDate: "2026-10-14", name: "Portfolio", startDate: "2026-10-14" },
      { endDate: "2026-11-20", name: "Job search", startDate: "2026-11-01" },
    ]);
  });

  it("never dates a phase, the plan's end or a phase's time by lessons it set aside", () => {
    const graph = parsePlanGraph({
      phases: [
        { milestone: null, name: "A1" },
        { milestone: null, name: "A2" },
        { milestone: null, name: "B1" },
      ],
    });

    const { estimate, phases } = summarizePlan({
      graph,
      items: [
        lesson({ day: "2026-12-07", phase: 0 }),
        lesson({ day: "2026-12-20", phase: 0 }),
        lesson({ day: "2026-12-05", phase: 2, status: "skipped" }),
        lesson({ day: "2026-12-28", phase: 2, status: "skipped" }),
      ],
      scheduleStart: fromIsoDate("2026-12-07"),
      windows: [],
    });

    expect(phases.map(({ endDate, startDate }) => ({ endDate, startDate }))).toStrictEqual([
      { endDate: "2026-12-20", startDate: "2026-12-07" },
      { endDate: null, startDate: null },
      { endDate: null, startDate: null },
    ]);

    expect(estimate.endDate).toStrictEqual(fromIsoDate("2026-12-20"));
    expect(phases.map(({ minutes }) => minutes)).toStrictEqual([20, 0, 0]);
  });
});
