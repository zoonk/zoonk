import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { changeGoalPlan } from "./change-goal-plan";
import { createGoalPlan } from "./create-goal-plan";

const NOW = new Date("2020-09-28T12:00:00Z");

/** Each later skill builds on the one before it in the area before, as a capstone does. */
async function setup({ dailyMinutes, targetDate }: { dailyMinutes: number; targetDate: string }) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    chapterPerSkill: true,
    phases: ["Basics", "Methods", "Capstone"],
    skills: [
      { area: "Basics", lessons: 12 },
      { area: "Basics", lessons: 12 },
      { area: "Methods", builds: 0, lessons: 12, phase: 1 },
      { area: "Methods", builds: 1, lessons: 12, phase: 1 },
      { area: "Capstone", builds: 2, lessons: 12, phase: 2 },
      { area: "Capstone", builds: 3, lessons: 12, phase: 2 },
    ],
  });

  const { goal, plan } = await unplannedGoalFixture({
    dailyMinutes,
    kind: "learn",
    settings: { startDate: "2020-09-28" },
    targetDate: new Date(`${targetDate}T00:00:00Z`),
    userId: user.id,
  });

  await createGoalPlan({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);

  const capstone = new Set(library.skills.slice(4).map((skill) => skill.id));

  const countCapstone = () =>
    prisma.planItem.count({
      where: { kind: "lesson", planId: plan.id, skillId: { in: [...capstone] }, status: "todo" },
    });

  return { capstone, countCapstone, goal };
}

describe("focusing on a later area of a plan short on time", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("brings it in, studying what it builds on first", async () => {
    const { countCapstone, goal } = await setup({ dailyMinutes: 10, targetDate: "2020-10-08" });

    await expect(countCapstone()).resolves.toBe(0);

    const result = await changeGoalPlan({
      goalId: goal.id,
      input: { operations: [{ areas: ["Capstone"], kind: "focusAreas" }] },
    });

    expect(result).toMatchObject({
      change: {
        effect: {
          areaStarts: [{ area: "Capstone", before: null }],
          phaseEnds: expect.arrayContaining([expect.objectContaining({ name: "Methods" })]),
        },
      },
      status: "applied",
    });

    await expect(countCapstone()).resolves.toBeGreaterThan(0);
  });

  it("names the daily time that brings it in when even its way in doesn't fit", async () => {
    const { countCapstone, goal } = await setup({ dailyMinutes: 10, targetDate: "2020-10-03" });

    const result = await changeGoalPlan({
      goalId: goal.id,
      input: { operations: [{ areas: ["Capstone"], kind: "focusAreas" }] },
    });

    expect(result).toMatchObject({ reason: "cantMove", status: "unchanged" });

    const minutes = result.status === "unchanged" ? (result.minutes ?? 0) : 0;

    expect(minutes).toBeGreaterThan(10);

    await changeGoalPlan({
      goalId: goal.id,
      input: {
        operations: [
          { kind: "setDailyMinutes", minutes },
          { areas: ["Capstone"], kind: "focusAreas" },
        ],
      },
    });

    await expect(countCapstone()).resolves.toBeGreaterThan(0);
  });

  it("says a focused area that still doesn't fit is out of the plan", async () => {
    const { goal } = await setup({ dailyMinutes: 10, targetDate: "2020-10-03" });

    const result = await changeGoalPlan({
      goalId: goal.id,
      input: { operations: [{ areas: ["Methods", "Capstone"], kind: "focusAreas" }] },
    });

    expect(result).toMatchObject({
      change: {
        effect: {
          areaStarts: expect.arrayContaining([
            {
              after: null,
              area: "Capstone",
              before: null,
              leftOut: true,
              minutes: expect.any(Number),
            },
          ]),
        },
      },
      status: "applied",
    });
  });

  it("says what brings in a subject the learner named that still doesn't fit", async () => {
    const { capstone, goal } = await setup({ dailyMinutes: 10, targetDate: "2020-10-03" });
    const [project = ""] = capstone;

    const result = await changeGoalPlan({
      goalId: goal.id,
      input: {
        operations: [
          {
            areas: ["Methods", "Capstone"],
            kind: "focusAreas",
            parts: [{ area: "Capstone", name: "Final project", skillIds: [project] }],
          },
        ],
      },
    });

    expect(result).toMatchObject({
      change: {
        effect: {
          areaStarts: expect.arrayContaining([
            expect.objectContaining({
              area: "Final project",
              leftOut: true,
              minutes: expect.any(Number),
            }),
          ]),
        },
      },
      status: "applied",
    });
  });
});
