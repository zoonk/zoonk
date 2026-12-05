import { describe, expect, it } from "vitest";
import { readUnitCallFact } from "../_utils/selected-item-contract";
import { buildPlan } from "./build-plan";
import { addDays, fromIsoDate } from "./plan-calendar";
import { type PlannedItem } from "./plan-items";
import { parsePlanSettings } from "./plan-state";
import { planUnitCalls } from "./unit-call-plan";

const today = fromIsoDate("2026-12-05");

describe(planUnitCalls, () => {
  it("reserves five weekly slots and a finished phase call before funding unit calls", () => {
    const unitCalls = { budgetMinutes: 52, chapterMinutes: 2, checkpointMinutes: 4, plus: true };

    const input = {
      goal: { dailyMinutes: 45, kind: "language" as const, targetDate: null },
      graph: { phases: [], skills: [] },
      items: [],
      lessons: [],
      mockMinutes: 0,
      mode: "forced" as const,
      paceFactor: 1,
      prerequisites: new Map(),
      readiness: new Map(),
      settings: parsePlanSettings({}),
      today,
      unitCalls,
    };

    const item = (day: number, overrides: Partial<PlannedItem>): PlannedItem => ({
      chapterId: null,
      completedAt: null,
      id: null,
      key: `lesson:${day}`,
      kind: "lesson",
      lessonId: `lesson-${day}`,
      minutes: 6,
      phase: 0,
      scheduledFor: addDays(today, day),
      skillId: null,
      status: "todo",
      titleSnapshot: "",
      ...overrides,
    });

    const weekly = [0, 7, 14, 21, 28].map((day) =>
      item(day, {
        key: `weekly:${day}`,
        kind: "checkpoint",
        lessonId: null,
        weeklyActivity: "conversation",
      }),
    );

    const items = [
      ...Array.from({ length: 30 }, (_, day) => item(day, { chapterId: `chapter-${day}` })),
      ...weekly,
      item(29, { key: "boss:0", kind: "boss", lessonId: null, status: "done" }),
    ];

    const plan = planUnitCalls({ built: { ...buildPlan(input), items }, input });

    const minutes = plan.items.reduce(
      (total, row) => total + (readUnitCallFact(row.facts)?.minutes ?? row.callMinutes ?? 0),
      0,
    );

    expect(minutes).toBe(52);
    expect(plan.items.filter((row) => readUnitCallFact(row.facts))).toHaveLength(14);
  });
});
